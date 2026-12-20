const assert=require("node:assert/strict"), Stub=class {}
const writes=[]
const requestUrl=async o=>{
 if(o.method==="GET")return {status:200,json:{items:[]}}
 writes.push(JSON.parse(o.body))
 return {status:200,json:{}}
}
const {remote,Cloud,key,day}=new Function("require","module",require("fs").readFileSync("main.js","utf8")+";return {remote,Cloud,key,day}")(()=>({requestUrl,PluginSettingTab:Stub,Plugin:Stub,Modal:Stub,ItemView:Stub,MarkdownRenderChild:Stub}),{})
;(async()=>{
const c=new Cloud({})
c.session={until:Infinity}
const d=key(new Date()),next=key(day(new Date(),1)),end=key(day(new Date(),2))
const item={id:"test",etag:"v",summary:"sample",start:{date:d},end:{date:end}}
const all=remote(item)
assert.equal(all.last,next)
await c.write(all)
assert.deepEqual(writes[0].end,item.end)
const span={...item,start:{dateTime:d+"T22:00:00+08:00"},end:{dateTime:next+"T01:00:00+08:00"}}
const e=remote(span)
assert.equal(e.last,next)
await c.write(e)
assert.equal(writes[1].end.dateTime,new Date(span.end.dateTime).toISOString())
assert.equal(remote({...span,end:{dateTime:next+"T00:00:00+08:00"}}).last,undefined)
for(const flag of [{recurringEventId:"r"},{attendees:[{}]},{organizer:{self:false}}]){
 const r=remote({...span,...flag})
 await assert.rejects(c.write(r,true))
}
assert.equal(writes.length,2)
assert.equal(remote({...item,status:"cancelled"}),undefined)
console.log("Ranges and read-only protections PASS")
})()
