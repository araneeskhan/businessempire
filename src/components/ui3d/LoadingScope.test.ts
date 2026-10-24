import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const src=path.resolve(__dirname,'../..');
function files(folder:string):string[]{return fs.readdirSync(folder,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(path.join(folder,entry.name)):[path.join(folder,entry.name)]);}
it('does not block any game screen behind a transition loader',()=>{
  const usages:{file:string;guard:string}[]=[];
  for(const file of files(src).filter(file=>file.endsWith('.tsx')&&!file.includes('.test.'))){
    const ast=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    const visit=(node:ts.Node)=>{
      if(ts.isJsxOpeningElement(node)&&node.tagName.getText(ast)==='ScreenTransition'){
        let parent:ts.Node|undefined=node.parent;
        while(parent&&!ts.isConditionalExpression(parent))parent=parent.parent;
        usages.push({file:path.relative(src,file).replace(/\\/g,'/'),guard:parent&&ts.isConditionalExpression(parent)?parent.condition.getText(ast):''});
      }
      ts.forEachChild(node,visit);
    };visit(ast);
  }
  expect(usages).toEqual([]);
});
