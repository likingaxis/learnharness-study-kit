const ns = "http://www.w3.org/2000/svg";
const tags = new Set("svg title desc defs marker g path rect circle ellipse line polyline polygon text tspan".split(" "));
const attrs = new Set(("xmlns viewBox width height preserveAspectRatio role aria-labelledby aria-label aria-describedby id " +
  "x y dx dy x1 x2 y1 y2 cx cy r rx ry d points transform opacity fill stroke fill-opacity stroke-opacity fill-rule " +
  "stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit vector-effect " +
  "font-family font-size font-weight font-style text-anchor baseline-shift dominant-baseline alignment-baseline letter-spacing text-decoration " +
  "refX refY markerWidth markerHeight markerUnits orient marker-start marker-mid marker-end").split(" "));

function validate(source) {
  function check(ok, reason) {
    if (!ok) throw Error(reason);
  }
  check(source.length <= 256000, "File troppo grande.");
  check(!/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source), "Direttive XML non consentite.");
  const doc = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = doc.documentElement;
  check(root.nodeName === "svg" && !doc.querySelector("parsererror"), "XML non valido.");
  const box = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  check(box?.length === 4 && box.every(Number.isFinite) && box.slice(2).every(n => n > 0 && n <= 16000)
    && Math.max(box[2]/box[3],box[3]/box[2]) <= 16, "viewBox mancante o non valido.");
  const ids = new Set(), refs = new Set();
  const nodes = doc.getElementsByTagName("*");
  check(nodes.length <= 2500, "Troppi elementi.");
  for (const el of nodes) {
    check(el.namespaceURI === ns && tags.has(el.nodeName) && (el === root || el.nodeName !== "svg"),
      "Elemento non supportato: " + el.nodeName);
    for (const {name, value} of el.attributes) {
      check(attrs.has(name), "Attributo non supportato: " + name);
      if (name === "id") {
        check(!ids.has(value), "ID duplicato.");
        ids.add(value);
      }
      if (name === "fill" || name === "stroke")
        check(/^(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d., %]+\))$/i.test(value.trim()), "Colore non supportato.");
      if (name.startsWith("marker-") && value !== "none") {
        const match = /^url\(#([\w.-]+)\)$/.exec(value);
        check(match && !el.closest("marker"), "Riferimento non consentito.");
        refs.add(match[1]);
      }
    }
  }
  for (const id of refs) check(doc.getElementById(id)?.nodeName === "marker", "Punta di freccia mancante.");
  // Serialize only the checked subtree. Display in an isolated image, never as inline HTML.
  root.removeAttribute("width");
  root.removeAttribute("height");
  const title = root.querySelector("title")?.textContent.trim() || "Schema SVG";
  return {title, ratio:box[2]/box[3], xml: new XMLSerializer().serializeToString(root)};
}

function make(tag, label) {
  const node = document.createElement(tag);
  if (label) node.textContent = label;
  return node;
}
function button(label, click) {
  const b = make("button", label);
  b.type = "button";
  b.onclick = click;
  return b;
}
async function renderPng(xml,ratio) {
  const width = Math.round(2400*Math.min(1,ratio));
  const height = Math.round(2400*Math.min(1,1/ratio));
  const source = xml.replace(/^<svg\b/, '<svg width="'+width+'" height="'+height+'"');
  const tmp = URL.createObjectURL(new Blob([source],{type:"image/svg+xml"}));
  try {
    const image = new Image();
    image.src = tmp;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(image,0,0,width,height);
    return await new Promise((resolve,reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(Error("PNG unavailable")), "image/png"));
  } finally { URL.revokeObjectURL(tmp); }
}

function mount(container, block, previews, settings) {
  const frame = make("div");
  frame.className = "lh-svg-tutor";
  container.append(frame);
  let url, dialog, observer;
  let update, timer, disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    block.signal.removeEventListener("abort", dispose);
    observer?.disconnect();
    clearTimeout(timer);
    previews.delete(update);
    dialog?.remove();
    frame.remove();
    if (url) URL.revokeObjectURL(url);
  }
  if (block.signal.aborted) { dispose(); return dispose; }
  block.signal.addEventListener("abort", dispose, {once:true});
  if (block.incomplete) {
    frame.textContent = "Disegno in corso…";
    return dispose;
  }
  try {
    const {xml, title, ratio} = validate(block.source);
    url = URL.createObjectURL(new Blob([xml], {type:"image/svg+xml;charset=utf-8"}));
    const img = make("img");
    img.draggable = false;
    img.title = "Clic per ingrandire · Ctrl+C per copiare";
    img.alt = title;
    img.style.aspectRatio = String(ratio);
    img.src = url;
    update = ({size,align}) => {
      frame.style.maxWidth = Math.min(680,520*ratio)*size/100 + "px";
      frame.style.marginLeft = align === "left" ? "0" : "auto";
      frame.style.marginRight = align === "right" ? "0" : "auto";
    };
    update(settings);
    previews.add(update);
    const save = make("a", "Scarica SVG");
    save.href = url;
    save.download = "schema-" + (title.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,60).replace(/^-|-$/g,"") || "lezione") + ".svg";
    dialog = make("dialog");
    dialog.className = "lh-svg-tutor";
    dialog.setAttribute("aria-label", title);
    const viewport = make("section");
    const large = img.cloneNode();
    large.removeAttribute("title");
    large.draggable = false;
    viewport.append(large);
    const controls = make("div");
    let scale = 100;
    const reset = button("100%", () => zoom(100));
    reset.title = "Adatta alla finestra";
    const minus = button("−", () => zoom(scale-25));
    const plus = button("+", () => zoom(scale+25));
    minus.title = "Riduci";
    plus.title = "Ingrandisci";
    function zoom(value) {
      if (!dialog.open) return;
      const {clientWidth:w,clientHeight:h} = viewport;
      if (!w || !h) return;
      const x = value === 100 ? .5 : (viewport.scrollLeft + w/2)/viewport.scrollWidth;
      const y = value === 100 ? .5 : (viewport.scrollTop + h/2)/viewport.scrollHeight;
      scale = Math.min(400, Math.max(50, value));
      // Scrollbars must not change the reference size for 100%.
      const width = Math.max(1,Math.floor(Math.min(viewport.offsetWidth-2,(viewport.offsetHeight-2)*ratio)*scale/100));
      large.style.width = width + "px";
      large.style.height = Math.floor(width/ratio) + "px";
      reset.textContent = scale + "%";
      minus.disabled = scale === 50;
      plus.disabled = scale === 400;
      viewport.dataset.pan = String(viewport.scrollWidth > viewport.clientWidth || viewport.scrollHeight > viewport.clientHeight);
      viewport.scrollTo(x*viewport.scrollWidth-viewport.clientWidth/2, y*viewport.scrollHeight-viewport.clientHeight/2);
    }
    observer = new ResizeObserver(() => zoom(scale));
    observer.observe(viewport,{box:"border-box"});
    const hint = make("span");
    hint.setAttribute("role","status");
    const copy = button("Copia immagine",copyImage);
    copy.className = "lh-svg-copy";
    copy.setAttribute("aria-live","polite");
    copy.title = "Copia PNG per Obsidian (Ctrl+C)";
    let copying = false;
    async function copyImage() {
      if (copying) return;
      copying = true;
      clearTimeout(timer);
      let label;
      try {
        await navigator.clipboard.write([new ClipboardItem({"image/png":renderPng(xml,ratio)})]);
        label = "Copiata!";
      } catch {
        label = "Copia non riuscita";
      } finally {
        copying = false;
      }
      if (disposed) return;
      if (dialog.open) copy.textContent = label;
      else hint.textContent = label;
      timer = setTimeout(()=>{copy.textContent="Copia immagine";hint.textContent="";},1800);
    }
    frame.addEventListener("keydown", e=>{
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase()==="c") {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) copyImage();
      }
    },true);
    controls.append(minus, reset, plus, copy, save, button("Chiudi", () => dialog.close()));
    dialog.append(viewport, controls);
    dialog.onclick = event => {
      if (event.target === viewport && !pan) dialog.close();
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
        dialog.close();
    };
    dialog.onkeydown = e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const action = {"+":plus,"=":plus,"-":minus,"0":reset}[e.key];
      if (action instanceof HTMLButtonElement) {
        e.preventDefault();
        e.stopPropagation();
        action.click();
      }
    };
    let pan;
    viewport.onpointerdown = e => {
      if (e.button !== 0 || e.target !== large || viewport.dataset.pan !== "true") return;
      large.setPointerCapture(e.pointerId);
      pan = [e.clientX+viewport.scrollLeft,e.clientY+viewport.scrollTop];
    };
    viewport.onpointermove = e => {
      if (pan && large.hasPointerCapture(e.pointerId))
        viewport.scrollTo(pan[0]-e.clientX,pan[1]-e.clientY);
    };
    viewport.onlostpointercapture = () => { pan = null; };
    function open() {
      if (dialog.open) return;
      hint.textContent = "";
      copy.textContent = "Copia immagine";
      dialog.showModal();
      zoom(100);
      viewport.scrollTo(0,0);
    }
    img.tabIndex = 0;
    img.setAttribute("role","button");
    img.setAttribute("aria-haspopup","dialog");
    img.onkeydown = e => {
      if (!e.repeat && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        open();
      }
    };
    img.onclick = open;
    frame.append(img, hint, dialog);
  } catch (error) {
    const details = make("details");
    details.append(make("summary", "Mostra sorgente"), make("pre", block.source.slice(0,256000)));
    frame.append(make("p", "SVG non visualizzato. " + error.message), details);
  }
  return dispose;
}

export async function activate(ctx) {
  const previews = new Set();
  let current = await ctx.call("get-preview",{});
  let saved = current, pending = false, failed = false, disposed = false;
  function display(next) {
    current = next;
    settings.update(schema());
    for (const update of previews) update(current);
  }
  // Keep the native slider responsive. Save only the latest value during rapid input.
  async function persist() {
    if (pending) return;
    pending = true;
    try {
      while (!disposed) {
        const key = Object.keys(current).find(k=>current[k] !== saved[k]);
        if (!key) break;
        saved = await ctx.call("set-preview",{key,value:current[key]});
      }
    } catch {
      failed = true;
      if (!disposed) display(saved);
    } finally { pending = false; }
  }
  const schema = () => ({rows:[
    {key:"size",type:"slider",label:"Dimensione anteprima (%)",min:50,max:175,step:5,
      description:failed ? "Salvataggio non riuscito. Riprova." :
        "70% compatta · 100% media · 130% grande. Lo zoom e la copia restano invariati."},
    {key:"align",type:"dropdown",label:"Allineamento in chat",options:[
      {value:"left",label:"Sinistra"},{value:"center",label:"Centro"},{value:"right",label:"Destra"}]}
  ].map(row=>({...row,value:current[row.key],onChange(value){
    failed = false;
    display({...current,[row.key]:value});
    void persist();
  }}))});
  const settings = ctx.registerSettings(schema());
  const unregister = ctx.registerCodeBlock({language:"svg", mount:(container,block)=>mount(container,block,previews,current)});
  return () => {disposed=true; unregister(); settings.dispose(); previews.clear();};
}
