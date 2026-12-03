const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

const root=path.join(__dirname,'..');

test('checked-in production files match the Vite build',()=>{
 const output=fs.mkdtempSync(path.join(os.tmpdir(),'zhixu-vite-build-'));
 try{
  const vite=path.join(root,'node_modules/vite/bin/vite.js');
  execFileSync(process.execPath,[vite,'build','--outDir',output],{cwd:root,stdio:'pipe'});
  for(const name of ['index.html','format-guide.html','app.js','vue-LICENSE.txt','vue-router-LICENSE.txt']){
   assert.deepEqual(fs.readFileSync(path.join(root,'dist',name)),fs.readFileSync(path.join(output,name)),
    name+' 与源码不一致，请先运行 npm run build');
  }
 }finally{fs.rmSync(output,{recursive:true,force:true});}
});

test('local HTML boots the Vue module and keeps browser dependencies in order',()=>{
 const html=fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
 assert.match(html,/<div id="app"><\/div>/);
 assert.match(html,/<script type="module"[^>]+src="\/app\.js"/);
 const scripts=['katex.min.js','mhchem.min.js','math-format.js','data-schema.js','image-references.js',
  'print-preview.js','editor-images.js','app.js'];
 const positions=scripts.map(file=>html.indexOf('/'+file+'"'));
 assert(positions.every((position,index)=>position>=0&&(index===0||position>positions[index-1])));
});
