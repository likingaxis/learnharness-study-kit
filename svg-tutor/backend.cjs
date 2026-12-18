const fs = require("node:fs");
const path = require("node:path");

exports.activate = ctx => {
  const file = path.join(ctx.dataDirectory,"preview.json");
  const valid = (key,v) => {
    if (key === "align") return ["left","center","right"].includes(v);
    return key === "size" && Number.isInteger(v) && v >= 50 && v <= 175 && v % 5 === 0;
  };
  let preview = {size:100,align:"center"};
  if (fs.existsSync(file)) {
    let saved;
    try { saved = JSON.parse(fs.readFileSync(file,"utf8")); }
    catch (error) { console.warn("SVG Tutor: impostazioni non leggibili", error.message); }
    for (const key of Object.keys(preview))
      if (valid(key,saved?.[key])) preview[key] = saved[key];
  }
  const get = ctx.handle("get-preview",()=>preview);
  const set = ctx.handle("set-preview",({key,value})=>{
    if (!valid(key,value)) throw Error("Valore non valido");
    const next = {...preview,[key]:value};
    fs.mkdirSync(ctx.dataDirectory,{recursive:true});
    fs.writeFileSync(file+".tmp",JSON.stringify(next));
    fs.renameSync(file+".tmp",file);
    preview = next;
    return preview;
  });
  const removeInstructions = ctx.registerInstructions({
    agents: ["teacher", "prober", "practice"],
    text: fs.readFileSync(path.join(ctx.directory, "instructions.md"), "utf8").trim()
  });
  return () => {get(); set(); removeInstructions();};
};
