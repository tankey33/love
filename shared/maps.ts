// GCJ-02 coordinates from AMap. Other map providers use address search to avoid coordinate-system offsets.
export type Place={id:string;name:string;address:string;lng:number;lat:number};
export type LocationData={location:string;location_address?:string|null;location_lng?:number|null;location_lat?:number|null;location_poi_id?:string|null};
export const coordinatesValid=(lng:unknown,lat:unknown):boolean=>typeof lng==='number'&&typeof lat==='number'&&Number.isFinite(lng)&&Number.isFinite(lat)&&lng>=-180&&lng<=180&&lat>=-90&&lat<=90;
export function locationText(a:LocationData){return [a.location,a.location_address].filter(Boolean).join(' · ')}
export function mapOptions(a:LocationData){
 const q=encodeURIComponent(locationText(a)),name=encodeURIComponent(a.location),address=encodeURIComponent(a.location_address??'');
 const pinned=coordinatesValid(a.location_lng,a.location_lat);
 return [
  {name:'高德地图',url:pinned?'https://uri.amap.com/marker?position='+a.location_lng+','+a.location_lat+'&name='+name+'&coordinate=gaode&callnative=1':'https://uri.amap.com/search?keyword='+q+'&callnative=1'},
  {name:'百度地图',url:'https://map.baidu.com/search/'+q},
  {name:'腾讯地图',url:pinned?'https://apis.map.qq.com/uri/v1/marker?marker=coord:'+a.location_lat+','+a.location_lng+';title:'+name+';addr:'+address+'&referer=nanju-three-oa':'https://apis.map.qq.com/uri/v1/search?keyword='+q+'&referer=nanju-three-oa'},
  {name:'Apple 地图',url:'https://maps.apple.com/?q='+q},
  {name:'Google Maps',url:'https://www.google.com/maps/search/?api=1&query='+q}
 ];
}
export const mapLinks=(a:LocationData)=>mapOptions(a).map(x=>x.name+'：'+x.url).join('\n');
