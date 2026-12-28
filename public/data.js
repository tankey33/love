'use strict';
// Curated business descriptions and qualitative research tags; not a market-data feed.
window.StockLabData = (() => {
 const sse = c => 'https://www.sse.com.cn/assortment/stock/list/info/company/index.shtml?COMPANY_CODE='+c;
 const groups = {
  tech:'科技通信', manufacture:'高端制造', consume:'消费医药', capital:'金融能源', broad:'宽基与红利',other:'其他 / 未分类'
 };
 const lines = {innovation:'国产创新', global:'出海经营', demand:'内需消费', infrastructure:'设备与能源'};
 const styles = {growth:'成长研究', mature:'成熟经营', cycle:'周期观察'};
 const axes = ['需求波动','竞争压力','技术迭代','政策监管','资源成本','海外敞口'];
 // 1=常规核查; 3=重点核查; 5=优先核查. Sector/business heuristic, not measured security risk.
 const risks = {
  foundry:{v:[5,5,5,5,3,5],why:'晶圆需求与产能利用率具有周期性；留意工艺竞争、设备出口限制及资本开支。'},
  equipment:{v:[5,5,5,5,3,3],why:'订单受晶圆厂投资周期影响；关注技术验证、设备国产化进展及出口限制。'},
  telecom:{v:[3,5,5,5,3,5],why:'通信设备换代与运营商开支影响业务；关注国际竞争、贸易合规和研发投入。'},
  imaging:{v:[3,5,5,5,3,5],why:'视觉智能行业技术演进快；留意项目交付、数据与贸易合规、国际市场。'},
  components:{v:[5,5,3,3,3,5],why:'消费电子需求与客户采购变化值得关注；核查客户集中度、利润率及海外生产经营。'},
  battery:{v:[5,5,5,3,5,5],why:'新能源需求、技术路线和产能竞争变化较快；关注锂等材料成本与海外布局。'},
  autos:{v:[5,5,5,3,5,5],why:'汽车销量、价格竞争与技术路线影响经营；留意材料成本、国际关税与海外渠道。'},
  appliance:{v:[3,5,3,1,3,5],why:'家电消费与替换需求、品牌竞争、原材料和海外经营是研究重点。'},
  machinery:{v:[5,5,3,3,5,5],why:'设备需求和基建施工具有周期性；关注钢材、海外订单、应收及售后。'},
  grid:{v:[3,3,5,5,3,1],why:'电网建设、招标和政策节奏影响项目交付；关注数字化产品升级与回款。'},
  liquor:{v:[5,3,1,3,1,1],why:'重点核查消费场景、渠道动销、库存与价格体系；品牌及行业监管亦不可忽视。'},
  dairy:{v:[3,5,1,3,5,1],why:'乳品消费、渠道竞争、原奶价格及食品质量管理是研究重点。'},
  pharma:{v:[3,5,5,5,3,3],why:'研发成功率、药品审批、支付政策、专利与商业化值得持续跟踪。'},
  medtech:{v:[3,5,5,5,3,5],why:'留意医院采购、设备迭代、质量监管、国际市场准入及渠道。'},
  bank:{v:[5,3,3,5,3,1],why:'重点核查经济周期、资产质量、净息差、资本充足率与监管政策。'},
  insurance:{v:[5,3,3,5,5,1],why:'利率、投资资产表现、赔付和监管影响保险经营；关注新业务及偿付能力。'},
  hydro:{v:[3,1,1,5,5,1],why:'流域来水、发电量、上网电价、电力政策与资本支出值得优先核查。'},
  coal:{v:[5,3,1,5,5,1],why:'煤炭价格、需求周期、矿山生产、安全与能源政策是主要观察项。'},
  mining:{v:[5,3,3,5,5,5],why:'矿产品价格、品位产量、建设成本及境外矿山运营、环保政策是关注重点。'}
 };
 const rows = [
  ['688981','中芯国际','tech','晶圆制造','提供集成电路晶圆代工及相关技术服务。',['innovation','infrastructure'],['growth','cycle'],'foundry','产能利用率、工艺进展、资本开支','https://www.sse.com.cn/star/market/stocklist/info/company/index.shtml?COMPANY_CODE=688981'],
  ['002371','北方华创','tech','半导体设备','研发和生产半导体工艺设备及电子元器件。',['innovation','infrastructure'],['growth','cycle'],'equipment','设备订单、研发投入、交付与验收','https://disc.static.szse.cn/download/disc/disk03/finalpage/2026-04-18/7df5d1c4-9c29-4d94-9bd2-495a7000e416.PDF'],
  ['000063','中兴通讯','tech','通信设备','提供运营商网络、政企及消费者通信产品与解决方案。',['innovation','global','infrastructure'],['growth','mature'],'telecom','运营商采购、研发投入、出口与合规','https://disc.static.szse.cn/download/disc/disk03/finalpage/2026-03-07/306809a4-bde6-4d6c-b782-e2bf9e2fbb75.PDF'],
  ['002415','海康威视','tech','视觉智能','围绕视频感知、视觉智能及相关软硬件提供产品与服务。',['innovation','global'],['growth','mature'],'imaging','项目需求、技术迭代、海外收入与合规','https://www.szse.cn/disclosure/notice/company/t20100526_508455.html'],
  ['002475','立讯精密','tech','电子组件','从事精密电子零组件、连接产品及相关制造服务。',['global','innovation'],['growth','cycle'],'components','主要客户需求、产能利用与利润率','https://disc.static.szse.cn/download/disc/disk03/finalpage/2026-04-15/417cfbc2-d955-443c-8396-8b44c136925a.PDF'],
  ['300750','宁德时代','manufacture','电池与储能','研发、生产和销售动力电池、储能电池及相关电池材料。',['innovation','global','infrastructure'],['growth','cycle'],'battery','电池出货、原料价格、储能订单与产能','https://disc.static.szse.cn/download/disc/disk03/finalpage/2026-07-25/8e6750da-b178-4be9-a74a-4b1d8fc42c58.PDF'],
  ['002594','比亚迪','manufacture','新能源汽车','业务涉及新能源汽车、动力电池及电子制造等领域。',['innovation','global','demand'],['growth','cycle'],'autos','销量与价格策略、研发、海外渠道','https://www.szse.cn/disclosure/notice/company/t20110628_508636.html'],
  ['000333','美的集团','manufacture','家电与工业技术','从事家电、工业技术及楼宇科技等业务。',['demand','global','innovation'],['mature','cycle'],'appliance','内外销、渠道、原料成本、经营现金流','https://www.szse.cn/disclosure/notice/company/t20130912_508749.html'],
  ['600031','三一重工','manufacture','工程机械','制造挖掘机械、混凝土机械等工程机械及相关产品。',['global','infrastructure'],['cycle','mature'],'machinery','工程机械需求、出口订单、应收与回款',sse('600031')],
  ['600406','国电南瑞','manufacture','电力自动化','提供电网自动化、电力信息通信及电力相关技术与装备。',['innovation','infrastructure'],['growth','mature'],'grid','电网投资计划、招标、订单交付',sse('600406')],
  ['600519','贵州茅台','consume','白酒','从事茅台酒及相关系列酒的生产和销售。',['demand'],['mature','cycle'],'liquor','渠道库存、批价、销售结构与现金流',sse('600519')],
  ['000858','五粮液','consume','白酒','生产和销售五粮液及其他浓香型白酒产品。',['demand'],['mature','cycle'],'liquor','渠道动销、产品结构、库存与价格体系','https://disc.static.szse.cn/download/disc/disk03/finalpage/2026-04-30/7b179575-3e07-4607-8d7e-d1bb9c4c8786.PDF'],
  ['600887','伊利股份','consume','乳制品','从事液态奶、奶粉、冷饮等乳制品及相关食品业务。',['demand','global'],['mature'],'dairy','原奶价格、渠道、产品需求与现金流',sse('600887')],
  ['600276','恒瑞医药','consume','创新药','从事药品研发、生产与销售，涉及多个治疗领域。',['innovation','demand','global'],['growth'],'pharma','研发管线、审批进展、商业化与支付政策',sse('600276')],
  ['300760','迈瑞医疗','consume','医疗器械','提供生命信息与支持、体外诊断、医学影像等医疗设备。',['innovation','global','demand'],['growth','mature'],'medtech','医疗设备采购、产品迭代、国际准入','https://www.szse.cn/disclosure/notice/t20181015_555701.html'],
  ['600036','招商银行','capital','商业银行','向个人与企业提供银行、财富管理等金融服务。',['demand'],['mature','cycle'],'bank','资产质量、净息差、资本水平与拨备',sse('600036')],
  ['601318','中国平安','capital','保险与金融','以保险为核心并开展银行、资产管理等金融业务。',['demand'],['mature','cycle'],'insurance','新业务价值、资产负债匹配、偿付能力',sse('601318')],
  ['600900','长江电力','capital','水力发电','以大型水电运营为主要业务，并开展相关电力经营。',['infrastructure'],['mature'],'hydro','来水、发电量、电价、资本支出与债务','https://static.cninfo.com.cn/finalpage/2026-04-30/1225262042.PDF'],
  ['601088','中国神华','capital','煤炭与电力','从事煤炭生产销售、电力及相关运输业务。',['infrastructure'],['mature','cycle'],'coal','煤价、产销量、运输及电力经营',sse('601088')],
  ['601899','紫金矿业','capital','有色金属','从事金、铜等矿产资源勘查、开发及相关生产经营。',['global','infrastructure'],['growth','cycle'],'mining','金属价格、矿山产量、建设成本、境外风险',sse('601899')]
 ];
 const sseETF=c=>'https://www.sse.com.cn/assortment/fund/list/etfinfo/basic/index.shtml?FUNDID='+c;
 const etfRisks={
  broad:{v:[1,3,3,3,3,1],why:'宽基分散行业持仓，但仍有权益市场整体波动；核查实际成交量、跟踪误差、折溢价与费率。'},
  thematic:{v:[5,5,3,3,3,1],why:'主题指数集中于特定行业，行业周期和估值波动更值得关注；成交量、跟踪误差和折溢价应查实际数据。'},
  dividend:{v:[3,3,3,3,3,1],why:'红利指数存在行业和因子集中，分红与利率变化会影响表现。核查持仓、流动性、跟踪误差及折溢价。'}
 };
 const etfAxes=['持仓集中','权益波动','流动性','跟踪误差','折溢价','结构复杂'];
 const funds=[
  ['510300','沪深300ETF华泰柏瑞','broad','沪深300指数','跟踪沪深300指数，覆盖沪深市场代表性大盘股票。',['demand'],['mature'],'broad','指数成份、权重、市盈率、费率',sseETF('510300')],
  ['510500','中证500ETF南方','broad','中证500指数','跟踪中证500指数，覆盖中等市值上市公司。',['demand'],['growth','cycle'],'broad','成份股分布、估值、跟踪表现',sseETF('510500')],
  ['512100','中证1000ETF南方','broad','中证1000指数','跟踪中证1000指数，覆盖较小市值上市公司。',['demand'],['growth','cycle'],'broad','小盘风格暴露、成交与费率',sseETF('512100')],
  ['510880','红利ETF华泰柏瑞','broad','上证红利指数','跟踪上证红利指数，关注高股息股票。',['demand'],['mature','cycle'],'dividend','行业集中度、股息率与指数规则',sseETF('510880')],
  ['588000','科创50ETF华夏','tech','科创50指数','跟踪上证科创板50成份指数。',['innovation'],['growth','cycle'],'thematic','科创行业分布、估值、权重',sseETF('588000')],
  ['512480','半导体ETF国联安','tech','中证全指半导体产品与设备指数','跟踪半导体产品与设备相关指数。',['innovation','infrastructure'],['growth','cycle'],'thematic','半导体周期、成份股集中度',sseETF('512480')],
  ['159995','芯片ETF华夏','tech','国证半导体芯片指数','跟踪国证半导体芯片指数。',['innovation'],['growth','cycle'],'thematic','芯片产业周期、指数权重','https://disc.static.szse.cn/disc/disk03/finalpage/2026-07-21/5aa1d26b-37c7-4403-aa43-06ef9928945b.PDF'],
  ['512660','军工ETF国泰','manufacture','中证军工指数','跟踪中证军工指数，聚焦军工产业相关上市公司。',['innovation','infrastructure'],['growth','cycle'],'thematic','行业订单周期与集中度',sseETF('512660')],
  ['512170','医疗ETF华宝','consume','中证医疗指数','跟踪中证医疗指数，覆盖医疗服务、器械等相关公司。',['innovation','demand'],['growth','cycle'],'thematic','医疗政策、指数成份及估值',sseETF('512170')],
  ['512290','生物医药ETF国泰','consume','中证生物医药指数','跟踪中证生物医药指数。',['innovation','demand'],['growth','cycle'],'thematic','研发、行业监管与集中度',sseETF('512290')],
  ['512800','银行ETF华宝','capital','中证银行指数','跟踪中证银行指数。',['demand'],['mature','cycle'],'thematic','银行资产质量、利率与指数权重',sseETF('512800')],
  ['512400','有色金属ETF南方','capital','中证申万有色金属指数','跟踪中证申万有色金属指数。',['global','infrastructure'],['cycle'],'thematic','商品价格、成份股集中度',sseETF('512400')]
 ];
 rows.push(
 ['601398','工商银行','capital','商业银行','提供公司金融、个人金融与资金业务。',['demand'],['mature','cycle'],'bank','资产质量、净息差与资本充足率',sse('601398')],
 ['601288','农业银行','capital','商业银行','提供城乡银行金融服务。',['demand'],['mature','cycle'],'bank','资产质量、拨备与净息差',sse('601288')],
 ['601988','中国银行','capital','商业银行','提供公司、个人及跨境金融服务。',['demand','global'],['mature','cycle'],'bank','境内外业务、净息差与风险成本',sse('601988')],
 ['601766','中国中车','manufacture','轨道交通装备','研制轨道交通装备及相关产品。',['global','infrastructure','innovation'],['mature','cycle'],'machinery','轨道交通订单、交付与出口',sse('601766')],
 ['600050','中国联通','tech','通信服务','提供移动、宽带、政企及数字化服务。',['innovation','infrastructure'],['mature'],'telecom','用户规模、资费、网络资本开支',sse('600050')],
 ['600028','中国石化','capital','油气与化工','从事油气勘探开发、炼油及化工产品经营。',['infrastructure','global'],['cycle','mature'],'mining','油价、炼化价差、资本开支',sse('600028')]
 );
 const companies=rows.map(([code,name,sector,industry,desc,logic,style,risk,study,source])=>({type:'stock',code,name,exchange:code.startsWith('6')?'SH':'SZ',sector,industry,desc,logic,style,risk,study,source}));
 companies.push(...funds.map(([code,name,sector,industry,desc,logic,style,risk,study,source])=>({type:'etf',code,name,exchange:code.startsWith('5')?'SH':'SZ',sector,industry,desc,logic,style,risk,study,source})));
 const profile=c=>{const p=c.type==='etf'?etfRisks[c.risk]:risks[c.risk];return p&&Array.isArray(p.v)&&p.v.length===6&&p.v.every(v=>[1,3,5].includes(v))?{...p,axes:c.type==='etf'?etfAxes:axes}:null};
 const curated=new Map(companies.map(c=>[c.code,c]));
 const sectorFor=(industry='')=>/半导体|计算机|软件|通信|电子|互联网/.test(industry)?'tech':/汽车|机械|装备|电机|电池|船舶|航空|制造/.test(industry)?'manufacture':/食品|饮料|医药|医疗|商贸|零售|旅游|家电|消费/.test(industry)?'consume':/银行|保险|证券|煤炭|石油|电力|能源|有色|金属/.test(industry)?'capital':/沪深300|中证500|中证1000|红利|上证50/.test(industry)?'broad':'other';
 function hydrate(rows){
  const all=new Map(curated);
  for(const [code,name,exchange,date,status,type,industry,price,time,source,change] of rows){
   const old=curated.get(code),kind=type==='etf'?'ETF':exchange==='BJ'?'北交所 A 股':exchange==='SH'?'沪市 A 股':'深市 A 股';
   all.set(code,{...(old||{sector:sectorFor(industry||''),industry:industry||'行业待核验',desc:kind+(date?' · '+date+' 上市':'')+(industry?' · '+industry:''),logic:[],style:[],study:'核查最新公告、经营情况与交易风险。',source:'https://quote.eastmoney.com/'+exchange.toLowerCase()+code+'.html'}),code,name,exchange,type,status,listDate:date,quote:Number.isFinite(price)&&price>0?{price,time,source,change}:null});
  }
  companies.splice(0,companies.length,...all.values());
 }
 
 return {companies,groups,lines,styles,axes,risks,profile,hydrate,asOf:'2026-12-25'};
})();
