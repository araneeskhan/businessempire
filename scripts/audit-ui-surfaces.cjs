// Inventory presentation entry points; this is not a substitute for device or visual testing.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..','src');
function files(folder){return fs.readdirSync(folder,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(path.join(folder,entry.name)):[path.join(folder,entry.name)]);}
const entries=[];
for(const file of files(root).filter(file=>file.endsWith('.tsx')&&!file.includes('.test.')&&/(Screen|Modal|Dialog)\.tsx$/.test(file))){
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),tags=new Set(),imports=[];
 function visit(node){
  if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node))tags.add(node.tagName.getText(source));
  if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier))imports.push(node.moduleSpecifier.text);
  ts.forEachChild(node,visit);
 }visit(source);
 entries.push({file:path.relative(root,file).replace(/\\/g,'/'),kind:/Screen\.tsx$/.test(file)?'screen':'dialog',shared3d:imports.some(value=>/ui3d|DistrictScreen|FacilityDistrict|DistrictBriefs/.test(value)),frames:[...tags].filter(tag=>/Modal|Dialog|District|Header3D|Screen3D/.test(tag)).sort()});
}
console.log(JSON.stringify({screens:entries.filter(row=>row.kind==='screen').length,dialogs:entries.filter(row=>row.kind==='dialog').length,entries},null,2));
