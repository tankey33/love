import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePlaces,searchPlaces} from '../worker/places.ts';
import {mapOptions,locationText} from '../shared/maps.ts';
test('parse AMap POIs with missing fields, invalid coordinates and duplicates',()=>{
 const poi={id:'A1',name:'火锅店',pname:'江苏省',cityname:'扬州市',adname:'仪征市',address:'测试路',location:'119.2,32.3'};
 const places=normalizePlaces({status:'1',pois:[poi,poi,{...poi,id:'BAD',location:'[],12'},{...poi,id:'A2',address:[],adname:[]}]});
 assert.deepEqual(places,[{id:'A1',name:'火锅店',address:'江苏省扬州市仪征市测试路',lng:119.2,lat:32.3},{id:'A2',name:'火锅店',address:'江苏省扬州市',lng:119.2,lat:32.3}]);
 assert.deepEqual(normalizePlaces({status:'1',pois:[]}),[]);
 assert.throws(()=>normalizePlaces({status:'0',infocode:'10001',info:'do not leak'}),/授权/);
});
test('server calls fixed HTTPS endpoint and sanitizes upstream errors',async()=>{
 await searchPlaces('test-key','火锅 &x=1','扬州',async(url,options)=>{
  assert.equal(url.origin,'https://restapi.amap.com');assert.equal(url.pathname,'/v3/place/text');assert.equal(url.searchParams.get('keywords'),'火锅 &x=1');assert.equal(url.searchParams.get('citylimit'),'true');assert.equal(options.redirect,'manual');
  return Response.json({status:'1',pois:[]})
 });
 await assert.rejects(searchPlaces('test-key','饭店','',async()=>{throw Error('test-key')}),e=>!e.message.includes('test-key')&&e.message.includes('网络连接失败'));
});
test('only AMap and Baidu are exposed; AMap uses GCJ-02 pins and Baidu searches by address',()=>{
 const a={location:'火锅店',location_address:'仪征市测试路',location_lng:119.2,location_lat:32.3};
 assert.equal(locationText(a),'火锅店 · 仪征市测试路');
 assert.match(mapOptions(a)[0].url,/marker\?position=119\.2,32\.3/);
 assert.deepEqual(mapOptions(a).map(m=>m.name),['高德地图','百度地图']);
 assert.equal(mapOptions(a)[1].url,'https://map.baidu.com/search/'+encodeURIComponent(locationText(a)));
 assert.match(mapOptions({location:'手动填写'})[0].url,/search\?keyword=/);
 assert.deepEqual(mapOptions({location:'手动填写'}).map(m=>m.name),['高德地图','百度地图']);
});

test('reject redirects without following and reject missing key',async()=>{
 let calls=0;
 await assert.rejects(searchPlaces('test-key','饭店','扬州',async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://example.invalid/'}})}),/跳转/);
 assert.equal(calls,1);
 await assert.rejects(searchPlaces('','饭店','扬州',async()=>{throw Error('unexpected request')}),/尚未配置/);
 await assert.rejects(searchPlaces('test-key','饭店','扬州',async()=>Response.json({status:'0',infocode:'10001',info:'secret'})),/10001/);
});

test('follow one same-host HTTPS redirect while keeping API key on AMap only',async()=>{
 let calls=0;
 const result=await searchPlaces('test-key','牛肉汤','扬州',async(url,options)=>{
  calls++;
  assert.equal(options.redirect,calls===1?'manual':'error');
  assert.equal(url.hostname,'restapi.amap.com');
  assert.equal(url.searchParams.get('key'),'test-key');
  if(calls===1)return new Response(null,{status:302,headers:{location:'/v3/place/text/'}});
  assert.equal(url.pathname,'/v3/place/text/');
  return Response.json({status:'1',pois:[]});
 });
 assert.deepEqual(result,[]);
 assert.equal(calls,2);
});
