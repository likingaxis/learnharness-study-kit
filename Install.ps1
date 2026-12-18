[CmdletBinding()]
param([string]$DataDir = "$env:APPDATA\LearnHarness\data", [string]$CryptoRoot, [switch]$TestMode)
$ErrorActionPreference = 'Stop'
if (!$TestMode -and (Get-Process LearnHarness -ErrorAction SilentlyContinue)) {throw 'Close LearnHarness first.'}
if (!(Test-Path -LiteralPath $DataDir -PathType Container)) {throw 'Start LearnHarness once, then close it.'}
$DataDir = (Resolve-Path -LiteralPath $DataDir).Path
function SaveKitJson($file,$obj) {
  $temp = "$file.kit.tmp"
  [IO.File]::WriteAllText($temp,($obj | ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
  Move-Item -LiteralPath $temp -Destination $file -Force
}
function ReadKitJson($file) {
  if(Test-Path -LiteralPath $file){return (Get-Content -LiteralPath $file -Raw -Encoding UTF8|ConvertFrom-Json)}
  return [pscustomobject]@{version=1}
}
function SetKitValue($obj,$key,$value){$obj|Add-Member -NotePropertyName $key -NotePropertyValue $value -Force}
$statePath=Join-Path $DataDir 'plugins-state.json'
$settingsPath=Join-Path $DataDir 'settings.json'
$state=ReadKitJson $statePath
$settings=ReadKitJson $settingsPath
if($state.version -ne 1 -or $settings.version -ne 1){throw 'Unsupported settings format.'}
if(!$state.enabled){SetKitValue $state enabled ([pscustomobject]@{})}
if(!$settings.agent){SetKitValue $settings agent ([pscustomobject]@{})}
if(!$settings.agent.prompts){SetKitValue $settings.agent prompts ([pscustomobject]@{})}
$ids=@('course-manager','svg-tutor')
if(!$state.communityEnabled -and (Get-ChildItem "$DataDir\plugins" -Directory -ErrorAction SilentlyContinue|Where-Object {$ids -notcontains $_.Name})){throw 'Review existing community plugins and enable them in LearnHarness first.'}
if($CryptoRoot){
 $CryptoRoot=(Resolve-Path -LiteralPath $CryptoRoot).Path
 foreach($file in 'crittografia unico.md','Assets\Cryptography_Exam_Roadmap_v2.md','Assets\Cryptography_Exam_Exercise_Index.md','Assets\Cryptography_Study_Method_Charter.md'){
  if(!(Test-Path -LiteralPath (Join-Path $CryptoRoot $file))){throw "Missing $file"}
 }
}
$backup=Join-Path $DataDir ('study-kit-backups\'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
New-Item -ItemType Directory -Path $backup|Out-Null
Write-Host "Local backup: $backup"
foreach($rel in 'settings.json','plugins-state.json','prompts\teacher','plugins\course-manager\dist','plugins\svg-tutor\dist'){
 $from=Join-Path $DataDir $rel
 if(Test-Path -LiteralPath $from){
  $to=Join-Path $backup $rel
  New-Item -ItemType Directory -Path (Split-Path $to) -Force|Out-Null
  Copy-Item -LiteralPath $from -Destination $to -Recurse
 }
}
foreach($id in $ids){
 $dest=Join-Path $DataDir "plugins\$id\dist"
 New-Item -ItemType Directory -Path $dest -Force|Out-Null
 foreach($src in Get-ChildItem "$PSScriptRoot\$id" -File){
  if($src.Name -eq 'course.json' -and (Test-Path "$dest\course.json")){continue}
  Copy-Item -LiteralPath $src.FullName -Destination $dest -Force
 }
 SetKitValue $state.enabled $id $true
}
if($CryptoRoot){SaveKitJson "$DataDir\plugins\course-manager\dist\course.json" @{root=$CryptoRoot}}
New-Item -ItemType Directory -Path "$DataDir\prompts\teacher" -Force|Out-Null
foreach($src in Get-ChildItem "$PSScriptRoot\teacher" -Filter '*.md'){
 Copy-Item -LiteralPath $src.FullName -Destination "$DataDir\prompts\teacher" -Force
 SetKitValue $settings.agent.prompts ("teacher/"+$src.Name) $true
}
SetKitValue $state communityEnabled $true
SaveKitJson $settingsPath $settings
SaveKitJson $statePath $state
Write-Host 'Study Kit installed. Start LearnHarness and select Course Manager.'
