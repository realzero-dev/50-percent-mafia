// Node-only fixture for testing the real compressed browser model assets.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm');
const dir=path.resolve(__dirname,'../public/models');
const sandbox={window:{}};
vm.runInNewContext(zlib.gunzipSync(fs.readFileSync(path.join(dir,'low.js.gz'))).toString('utf8'),sandbox);
globalThis.MafiaModelData=sandbox.window.MafiaModelData;
const models=require('../public/model-runtime');
for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.json.gz')))models.installHigh(file.slice(0,-8),JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir,file)))));
module.exports=models;
