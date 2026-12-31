const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../apps-script/WarehouseClient.html','utf8');
const code=source.slice(source.indexOf('function table('),source.indexOf('function cell('));
function node(tag,content='',cls=''){
 return {tag,textContent:content,className:cls,dataset:{},children:[],listeners:{},
 setAttribute(){},append(...items){this.children.push(...items)},replaceChildren(...items){this.children=[...items]},
 addEventListener(type,fn){this.listeners[type]=fn;}};
}
function fixture(){const c=vm.createContext({make:(tag,cls)=>node(tag,'',cls),text:node});vm.runInContext(code,c);return c;}
test('large lists construct only the visible page; revisits preserve generated controls and row state',()=>{
 const c=fixture(),root=node('div'),items=Array.from({length:2000},(_,i)=>i),visited=[],widgets=[];
 c.table(root,['ID','Value'],items,{size:10,rowFor:id=>{visited.push(id);const widget=node('input');widgets[id]=widget;return [id,{node:widget}];}});
 const total=()=>root.children[0].children[0].children[1].children;
 const controls=root.children[1].children[1];
 assert.equal(visited.length,10);
 assert.equal(total().length,10);assert.deepEqual(total().map(x=>x.children[0].textContent),['0','1','2','3','4','5','6','7','8','9']);
 widgets[0].value='stock input';
 controls.children[1].listeners.click();
 assert.equal(visited.length,20);
 assert.equal(total()[0].children[0].textContent,'10');
 controls.children[0].listeners.click();assert.equal(visited.length,20);
 assert.equal(total()[0].children[1].children[0],widgets[0]);assert.equal(widgets[0].value,'stock input');
});
test('empty list keeps its accessible empty-state message and does not map any row',()=>{
 const c=fixture(),root=node('div');let count=0;
 c.table(root,['ID'],[],{emptyMessage:'Kosong',rowFor:()=>{count++;return []}});
 assert.equal(root.children.length,1);assert.equal(root.children[0].children[0].children[1].children[0].children[0].textContent,'Kosong');assert.equal(count,0);
});
