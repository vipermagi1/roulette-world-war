/*!
 * rww-core.js — 룰렛 세계전쟁 공용 게임 코어 (브라우저 window.RWWCore · Vercel Serverless require)
 *
 * · 176개국 압축 메타데이터(3글자 코드 · 한국어 이름 · 중심 좌표 · 육지 이웃)와
 *   대륙별 "명시적 국가 허용 목록"(REGION_SETS)을 한 곳에서 관리합니다.
 * · 룰렛 1(방향) · 룰렛 2(영토 비례) 생성과 스핀 계산은 모두 순수 함수 —
 *   로컬 2인 대전(index.html)과 온라인 대전(api/room.js)이 "같은 함수"로 계산하므로
 *   두 브라우저가 정확히 같은 각도·같은 승자를 같은 그림으로 재생합니다.
 * · 비밀값 없음: Supabase URL/키 등은 절대 이 파일에 넣지 않습니다.
 *
 * 브라우저: <script src="rww-core.js"></script> → window.RWWCore
 * Node    : const Core = require('../rww-core.js')
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------ 국가 메타데이터
   * [국가ID, 3글자코드, 한국어이름, 중심x, 중심y, 육지이웃ID목록]
   * index.html 의 WORLD_DATA(자연지리 1:110m 경로, 1000×520 좌표계)와 같은 순서·같은 좌표.
   * 국경이 없는 섬나라(JPN·AUS 등)는 nb 가 빈 배열이며, 게임에서는 "국경 이웃이 없으면
   * 남은 적 제국 전체"를 후보로 삼습니다.
   */
  var RAW = [
    ["242","FJI","피지",983.1,353.7,[]], ["834","TZA","탄자니아",595.5,316.7,["108","180","404","454","508","646","800","894"]], ["732","ESH","서사하라",467.5,219.2,["012","478","504"]],
    ["124","CAN","캐나다",269.8,116.1,["840"]], ["840","USA","미국",248.2,171.0,["124","484"]], ["398","KAZ","카자흐스탄",664.1,143.3,["156","417","643","795","860"]],
    ["860","UZB","우즈벡",659.5,163.3,["004","398","417","762","795"]], ["598","PNG","파푸아뉴기니",896.8,318.0,["360"]], ["360","IDN","인도네시아",814.1,297.6,["458","598","626"]],
    ["032","ARG","아르헨티나",331.9,408.4,["068","076","152","600","858"]], ["152","CHL","칠레",317.0,414.1,["032","068","604"]], ["180","COD","콩고민주",564.9,305.9,["024","108","140","178","646","728","800","834","894"]],
    ["706","SOM","소말리아",625.8,281.6,["000_sl","231","404"]], ["404","KEN","케냐",604.1,294.9,["231","706","728","800","834"]], ["729","SDN","수단",581.2,245.8,["140","148","231","232","434","728","818"]],
    ["148","TCD","차드",550.6,247.9,["120","140","434","562","729"]], ["332","HTI","아이티",303.2,236.4,["214"]], ["214","DOM","도미니카",309.1,236.5,["332"]],
    ["643","RUS","러시아",718.5,105.0,["031","112","156","233","246","268","398","408","428","440","496","578","616","804"]], ["044","BHS","바하마",291.4,218.4,[]], ["238","FLK","포클랜드",358.1,461.4,[]],
    ["578","NOR","노르웨이",529.6,95.3,["246","643","752"]], ["304","GRL","그린란드",417.1,69.5,[]], ["260","ATF","프랑스령 남방",668.5,454.0,[]],
    ["626","TLS","동티모르",845.9,324.7,["360"]], ["710","ZAF","남아공",566.5,389.3,["072","426","508","516","716","748"]], ["426","LSO","레소토",574.4,391.5,["710"]],
    ["484","MEX","멕시코",225.5,220.4,["084","320","840"]], ["858","URY","우루과이",353.6,401.6,["032","076"]], ["076","BRA","브라질",355.0,331.1,["032","068","170","250","328","600","604","740","858","862"]],
    ["068","BOL","볼리비아",324.3,350.1,["032","076","152","600","604"]], ["604","PER","페루",296.0,326.0,["068","076","152","170","218"]], ["170","COL","콜롬비아",298.9,284.3,["076","218","591","604","862"]],
    ["591","PAN","파나마",280.0,269.6,["170","188"]], ["188","CRI","코스타리카",269.1,265.0,["558","591"]], ["558","NIC","니카라과",267.6,255.8,["188","340"]],
    ["340","HND","온두라스",263.9,249.5,["222","320","558"]], ["222","SLV","엘살바도르",257.3,253.0,["320","340"]], ["320","GTM","과테말라",253.9,246.7,["084","222","340","484"]],
    ["084","BLZ","벨리즈",259.0,241.9,["320","484"]], ["862","VEN","베네수엘라",318.2,273.9,["076","170","328"]], ["328","GUY","가이아나",337.7,281.5,["076","740","862"]],
    ["740","SUR","수리남",346.1,283.6,["076","250","328"]], ["250","FRA","프랑스",505.8,148.1,["056","076","276","380","442","724","740","756"]], ["218","ECU","에콰도르",284.1,301.4,["170","604"]],
    ["630","PRI","푸에르토리코",319.7,238.6,[]], ["388","JAM","자메이카",290.2,238.9,[]], ["192","CUB","쿠바",287.2,227.7,[]],
    ["716","ZWE","짐바브웨",580.7,357.1,["072","508","710","894"]], ["072","BWA","보츠와나",564.0,367.3,["516","710","716","894"]], ["516","NAM","나미비아",546.1,367.3,["024","072","710","894"]],
    ["686","SEN","세네갈",460.4,251.0,["270","324","466","478","624"]], ["466","MLI","말리",490.3,241.7,["012","324","384","478","562","686","854"]], ["478","MRT","모리타니",472.1,232.3,["012","466","686","732"]],
    ["204","BEN","베냉",506.4,266.0,["562","566","768","854"]], ["562","NER","니제르",525.3,241.4,["012","120","148","204","434","466","566","854"]], ["566","NGA","나이지리아",521.9,266.3,["120","204","562"]],
    ["120","CMR","카메룬",534.7,278.7,["140","148","178","226","266","562","566"]], ["768","TGO","토고",502.7,269.8,["204","288","854"]], ["288","GHA","가나",496.6,271.5,["384","768","854"]],
    ["384","CIV","코트디부아르",484.6,272.7,["288","324","430","466","854"]], ["324","GIN","기니",469.7,263.5,["384","430","466","624","686","694"]], ["624","GNB","기니비사우",458.6,258.4,["324","686"]],
    ["430","LBR","라이베리아",474.1,276.3,["324","384","694"]], ["694","SLE","시에라리온",467.6,269.6,["324","430"]], ["854","BFA","부르키나파소",495.1,257.5,["204","288","384","466","562","768"]],
    ["140","CAF","중앙아프리카",556.0,275.9,["120","148","178","180","728","729"]], ["178","COG","콩고",541.7,299.4,["024","120","140","180","266"]], ["266","GAB","가봉",532.2,298.9,["120","178","226"]],
    ["226","GNQ","적도기니",528.6,291.5,["120","266"]], ["894","ZMB","잠비아",575.8,339.5,["024","072","180","454","508","516","716","834"]], ["454","MWI","말라위",593.4,338.8,["508","834","894"]],
    ["508","MOZ","모잠비크",596.3,351.7,["454","710","716","748","834","894"]], ["748","SWZ","에스와티니",583.6,381.4,["508","710"]], ["024","AGO","앙골라",547.9,336.0,["178","180","516","894"]],
    ["108","BDI","부룬디",582.4,307.5,["180","646","834"]], ["376","ISR","이스라엘",591.9,196.1,["275","400","422","760","818"]], ["422","LBN","레바논",593.4,188.3,["376","760"]],
    ["450","MDG","마다가스카르",626.4,358.5,[]], ["275","PSE","팔레스타인",592.5,194.6,["376","400"]], ["270","GMB","감비아",457.8,253.8,["686"]],
    ["788","TUN","튀니지",524.8,187.5,["012","434"]], ["012","DZA","알제리",506.9,206.8,["434","466","478","504","562","732","788"]], ["400","JOR","요르단",596.6,196.8,["275","368","376","682","760"]],
    ["784","ARE","UAE",645.3,220.5,["512","682"]], ["634","QAT","카타르",636.8,215.8,["682"]], ["414","KWT","쿠웨이트",625.8,203.0,["368","682"]],
    ["368","IRQ","이라크",614.3,191.1,["364","400","414","682","760","792"]], ["512","OMN","오만",651.5,231.1,["682","784","887"]], ["548","VUT","바누아투",954.9,345.3,[]],
    ["116","KHM","캄보디아",786.8,256.3,["418","704","764"]], ["764","THA","태국",775.2,248.9,["104","116","418","458"]], ["418","LAO","라오스",781.3,237.9,["104","116","156","704","764"]],
    ["104","MMR","미얀마",760.2,229.7,["050","156","356","418","764"]], ["704","VNM","베트남",788.8,243.7,["116","156","418"]], ["408","PRK","북한",823.0,168.4,["156","410","643"]],
    ["410","KOR","대한민국",829.7,180.2,["408"]], ["496","MNG","몽골",753.1,147.4,["156","643"]], ["356","IND","인도",713.6,223.7,["050","064","104","156","524","586"]],
    ["050","BGD","방글라데시",742.0,220.6,["104","356"]], ["064","BTN","부탄",740.4,209.1,["156","356"]], ["524","NPL","네팔",722.8,206.5,["156","356"]],
    ["586","PAK","파키스탄",682.8,201.0,["004","156","356","364"]], ["004","AFG","아프가니스탄",672.0,188.5,["156","364","586","762","795","860"]], ["762","TJK","타지크",681.6,173.3,["004","156","417","860"]],
    ["417","KGZ","키르기스",688.3,164.0,["156","398","762","860"]], ["795","TKM","투르크멘",651.3,171.7,["004","364","398","860"]], ["364","IRN","이란",642.1,192.9,["004","031","051","368","586","792","795"]],
    ["760","SYR","시리아",600.0,184.8,["368","376","400","422","792"]], ["051","ARM","아르메니아",614.2,168.1,["031","268","364","792"]], ["752","SWE","스웨덴",536.3,100.0,["246","578"]],
    ["112","BLR","벨라루스",566.1,126.7,["428","440","616","643","804"]], ["804","UKR","우크라이나",575.8,140.1,["112","348","498","616","642","643","703"]], ["616","POL","폴란드",546.0,130.9,["112","203","276","440","643","703","804"]],
    ["040","AUT","오스트리아",534.4,144.8,["203","276","348","380","703","705","756"]], ["348","HUN","헝가리",547.5,146.1,["040","191","642","688","703","705","804"]], ["498","MDA","몰도바",569.7,146.1,["642","804"]],
    ["642","ROU","루마니아",561.6,150.3,["100","348","498","688","804"]], ["440","LTU","리투아니아",555.8,121.3,["112","428","616","643"]], ["428","LVA","라트비아",557.3,116.8,["112","233","440","643"]],
    ["233","EST","에스토니아",558.9,111.3,["428","643"]], ["276","DEU","독일",524.7,134.1,["040","056","203","208","250","442","528","616","756"]], ["100","BGR","불가리아",563.2,160.1,["300","642","688","792","807"]],
    ["300","GRC","그리스",557.5,170.9,["008","100","792","807"]], ["792","TUR","튀르키예",590.3,172.1,["051","100","268","300","364","368","760"]], ["008","ALB","알바니아",550.7,165.2,["000_xk","300","499","807"]],
    ["191","HRV","크로아티아",541.1,153.0,["070","348","499","688","705"]], ["756","CHE","스위스",520.0,147.4,["040","250","276","380"]], ["442","LUX","룩셈부르크",514.4,138.1,["056","250","276"]],
    ["056","BEL","벨기에",511.0,135.4,["250","276","442","528"]], ["528","NLD","네덜란드",513.1,130.4,["056","276"]], ["620","PRT","포르투갈",479.5,170.0,["724"]],
    ["724","ESP","스페인",490.8,167.8,["250","620"]], ["372","IRL","아일랜드",481.0,127.7,["826"]], ["540","NCL","뉴칼레도니아",946.4,364.7,[]],
    ["090","SLB","솔로몬제도",937.1,322.0,[]], ["554","NZL","뉴질랜드",925.5,437.3,[]], ["036","AUS","호주",858.1,378.2,[]],
    ["144","LKA","스리랑카",721.7,272.2,[]], ["156","CHN","중국",766.7,180.6,["004","064","104","356","398","408","417","418","496","524","586","643","704","762"]], ["158","TWN","대만",824.5,220.9,[]],
    ["380","ITA","이탈리아",530.7,157.9,["040","250","705","756"]], ["208","DNK","덴마크",521.6,118.6,["276"]], ["826","GBR","영국",493.8,125.8,["372"]],
    ["352","ISL","아이슬란드",459.4,92.9,[]], ["031","AZE","아제르바이잔",621.0,167.9,["051","268","364","643"]], ["268","GEO","조지아",609.4,161.9,["031","051","643","792"]],
    ["608","PHL","필리핀",831.0,246.5,[]], ["458","MYS","말레이시아",815.7,285.5,["096","360","764"]], ["096","BRN","브루나이",816.3,281.8,["458"]],
    ["705","SVN","슬로베니아",536.9,149.5,["040","191","348","380"]], ["246","FIN","핀란드",557.0,94.9,["578","643","752"]], ["703","SVK","슬로바키아",547.5,141.3,["040","203","348","616","804"]],
    ["203","CZE","체코",537.1,138.1,["040","276","616","703"]], ["232","ERI","에리트레아",605.4,247.5,["231","262","729"]], ["392","JPN","일본",853.4,181.6,[]],
    ["600","PRY","파라과이",343.2,371.0,["032","068","076"]], ["887","YEM","예멘",629.4,246.0,["512","682"]], ["682","SAU","사우디",619.3,219.8,["368","400","414","512","634","784","887"]],
    ["000_nc","NCY","북키프로스",586.9,183.9,["196"]], ["196","CYP","키프로스",585.7,185.1,["000_nc"]], ["504","MAR","모로코",477.6,201.3,["012","732"]],
    ["818","EGY","이집트",579.5,212.1,["376","434","729"]], ["434","LBY","리비아",547.8,210.5,["012","148","562","729","788","818"]], ["231","ETH","에티오피아",608.6,269.2,["000_sl","232","262","404","706","728","729"]],
    ["262","DJI","지부티",616.3,259.2,["000_sl","231","232"]], ["000_sl","SML","소말릴란드",626.8,265.7,["231","262","706"]], ["800","UGA","우간다",589.1,292.6,["180","404","646","728","834"]],
    ["646","RWA","르완다",582.4,303.2,["108","180","800","834"]], ["070","BIH","보스니아",544.4,155.6,["191","499","688"]], ["807","MKD","북마케도니아",554.8,163.7,["000_xk","008","100","300","688"]],
    ["688","SRB","세르비아",551.9,155.4,["000_xk","070","100","191","348","499","642","807"]], ["499","MNE","몬테네그로",548.4,160.0,["000_xk","008","070","191","688"]], ["000_xk","XKX","코소보",552.5,160.6,["008","499","688","807"]],
    ["780","TTO","트리니다드",331.9,263.5,[]], ["728","SSD","남수단",583.0,273.5,["140","180","231","404","729","800"]]
  ];

  /** 국가ID → [3글자코드, 한국어이름] (기존 index.html 의 KO_NAMES 를 계승 + 누락분 보강) */
  var KO_NAMES = {};
  var COUNTRIES = RAW.map(function (row) {
    var c = { id: row[0], code: row[1], name: row[2], cx: row[3], cy: row[4], nb: row[5].slice() };
    KO_NAMES[c.id] = [c.code, c.name];
    return c;
  });
  var BY_ID = {};
  COUNTRIES.forEach(function (c) { BY_ID[c.id] = c; });

  /* ------------------------------------------------------------ 대륙별 허용 목록
   * 사각형 위경도 bbox 대신 "정확히 이 대륙에 속하는 국가 ID"만 직접 나열합니다.
   *  · asia     : 동아시아 · 동남아시아 · 남아시아 · 중앙아시아 · 코카서스 + 중동(서아시아)만.
   *               아프리카(EGY·SDN·아랍권 아프리카 등) · 유럽(ROU·BLR·MDA·UKR·RUS) · 오세아니아(PNG) 제외
   *  · africa   : 아프리카 대륙 + 마다가스카르만. 중동(서아시아) · 키프로스 · 유럽(FRA 등) 제외
   *  · europe   : 유럽만. 튀니지(TUN) · 시리아(SYR) · 튀르키예/코카서스/키프로스 제외
   *  · americas : 북미 · 중미 · 남미 · 카리브해
   *  · world    : 176개국 전체 (목록 없음)
   */
  var REGION_SETS = {
    asia: [
      // 동아시아
      '410', '408', '392', '156', '158', '496',
      // 동남아시아
      '704', '418', '116', '764', '104', '458', '096', '360', '608', '626',
      // 남아시아
      '356', '586', '050', '144', '524', '064', '004',
      // 중앙아시아
      '398', '860', '795', '417', '762',
      // 코카서스
      '268', '051', '031',
      // 중동 (서아시아)
      '792', '196', '000_nc', '760', '422', '376', '275', '400', '368', '364',
      '682', '414', '634', '784', '512', '887'
    ],
    africa: [
      '012', '024', '204', '072', '854', '108', '120', '140', '148', '178', '180', '384',
      '262', '818', '226', '232', '748', '231', '266', '270', '288', '324', '624', '404',
      '426', '430', '434', '450', '454', '466', '478', '504', '508', '516', '562', '566',
      '646', '686', '694', '706', '000_sl', '710', '728', '729', '834', '768', '788', '800',
      '732', '894', '716'
    ],
    europe: [
      '578', '250', '752', '112', '804', '616', '040', '348', '498', '642', '440', '428',
      '233', '276', '100', '300', '008', '191', '756', '442', '056', '528', '620', '724',
      '372', '380', '208', '826', '352', '705', '246', '703', '203', '070', '807', '688',
      '499', '000_xk'
    ],
    americas: [
      '124', '840', '032', '152', '332', '214', '044', '238', '484', '858', '076', '068',
      '604', '170', '591', '188', '558', '340', '222', '320', '084', '862', '328', '740',
      '218', '630', '388', '192', '600', '780'
    ]
  };

  /** 지도 메타: 라벨 · 부제 · 목표 가로세로비(viewBox 를 이 비율로 정돈) · 기본 시작 나라 [P1, P2] */
  var MAP_META = {
    world:    { key: 'world',    label: '🌍 세계 지도',      sub: 'Natural Earth',      aspect: 1000 / 520, starts: ['410', '392'] },
    asia:     { key: 'asia',     label: '🏯 아시아 지도',    sub: '중동(서아시아) 포함', aspect: 1.5,        starts: ['410', '392'] },
    europe:   { key: 'europe',   label: '🏰 유럽 지도',      sub: '유럽 대륙',          aspect: 1.35,       starts: ['250', '276'] },
    americas: { key: 'americas', label: '🗽 아메리카 지도',  sub: '북미·중미·남미',     aspect: 0.75,       starts: ['840', '076'] },
    africa:   { key: 'africa',   label: '🦁 아프리카 지도',  sub: '아프리카 대륙만',    aspect: 1.0,        starts: ['818', '710'] }
  };

  var MAP_KEYS = ['world', 'asia', 'europe', 'americas', 'africa'];
  var COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  var MIN_SLICE_DEG = 22;
  var MAX_SLICES = 8;
  var WHEEL2_MIN_PCT = 0.05;
  var WHEEL2_MAX_PCT = 0.95;
  var MAX_RETRIES = 3;
  var MAX_NAME_LEN = 12;
  var ROOM_CODE_LEN = 4;
  var ROOM_CODE_RE = /^[0-9]{4}$/;

  /* ------------------------------------------------------------ 유틸 */
  function hasOwn(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function clampRetries(v) {
    var n = (typeof v === 'number' && isFinite(v)) ? Math.floor(v) : 0;
    if (n < 0) n = 0;
    if (n > MAX_RETRIES) n = MAX_RETRIES;
    return n;
  }

  /** 재도전 기회 상태 정규화 — retriesLeft 가 없는 구버전 방은 0/0 으로 취급합니다. */
  function normalizeRetries(raw) {
    var r = (raw && typeof raw === 'object') ? raw : {};
    return { p1: clampRetries(r.p1), p2: clampRetries(r.p2) };
  }

  /** 새 대전의 재도전 기회 초기값 (각 플레이어 MAX_RETRIES 회) */
  function createRetries() {
    return { p1: MAX_RETRIES, p2: MAX_RETRIES };
  }

  function normName(raw, fallback) {
    var s = (raw === null || raw === undefined) ? '' : String(raw);
    // eslint-disable-next-line no-control-regex
    s = s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
    var chars = Array.from ? Array.from(s) : s.split('');
    if (chars.length > MAX_NAME_LEN) s = chars.slice(0, MAX_NAME_LEN).join('');
    if (!s) s = fallback || '';
    return s;
  }

  /** 숫자 4자리 방 코드 ('0000'~'9999', 앞자리 0 보존) */
  function normRoomCode(raw) {
    var s = String(raw === null || raw === undefined ? '' : raw).replace(/[^0-9]/g, '');
    return s.length === ROOM_CODE_LEN ? s : '';
  }

  function isValidRoomCode(code) {
    return typeof code === 'string' && ROOM_CODE_RE.test(code);
  }

  function norm360(a) { a = a % 360; return a < 0 ? a + 360 : a; }

  /* ------------------------------------------------------------ 지도 / 대륙 */
  function isValidMapKey(k) { return typeof k === 'string' && MAP_KEYS.indexOf(k) >= 0; }

  function regionSet(mapKey) {
    if (mapKey === 'world' || !mapKey) return null;
    return hasOwn(REGION_SETS, mapKey) ? REGION_SETS[mapKey] : null;
  }

  /** 해당 지도에 속한 국가 배열 (원본 RAW 순서 유지 — 색 인덱스도 이 순서를 따릅니다) */
  function listCountries(mapKey) {
    if (!mapKey || mapKey === 'world') return COUNTRIES.slice();
    var set = regionSet(mapKey);
    if (!set) return null;
    var allow = {};
    set.forEach(function (id) { allow[id] = true; });
    return COUNTRIES.filter(function (c) { return allow[c.id]; });
  }

  function countryInMap(mapKey, id) {
    if (!BY_ID[id]) return false;
    if (!mapKey || mapKey === 'world') return true;
    var set = regionSet(mapKey);
    return !!set && set.indexOf(id) >= 0;
  }

  function byId(id) { return BY_ID[id] || null; }

  /** 지도별 기본 시작 나라 [P1, P2] — 지도에 없으면 목록의 앞쪽 나라로 보정 */
  function defaultStarts(mapKey) {
    var meta = MAP_META[mapKey] || MAP_META.world;
    var list = listCountries(mapKey) || [];
    var p1 = meta.starts[0], p2 = meta.starts[1];
    if (!countryInMap(mapKey, p1)) p1 = list.length ? list[0].id : null;
    if (!countryInMap(mapKey, p2) || p2 === p1) {
      var alt = null;
      for (var i = 0; i < list.length; i++) { if (list[i].id !== p1) { alt = list[i].id; break; } }
      p2 = alt || null;
    }
    return [p1, p2];
  }

  /* ------------------------------------------------------------ 제국(영토) 통계 */
  /** ownerByCountry: { 국가ID: 소유제국ID } → { 제국ID: {id, count, territories, cx, cy} } */
  function ownerStats(ownerByCountry) {
    var stats = {};
    Object.keys(ownerByCountry || {}).forEach(function (cid) {
      var o = ownerByCountry[cid];
      if (!stats[o]) stats[o] = { id: o, count: 0, territories: [], cx: 0, cy: 0, _sx: 0, _sy: 0 };
      var c = BY_ID[cid];
      stats[o].count += 1;
      stats[o].territories.push(cid);
      stats[o]._sx += c ? c.cx : 0;
      stats[o]._sy += c ? c.cy : 0;
    });
    Object.keys(stats).forEach(function (o) {
      stats[o].cx = stats[o]._sx / stats[o].count;
      stats[o].cy = stats[o]._sy / stats[o].count;
      delete stats[o]._sx; delete stats[o]._sy;
    });
    return stats;
  }

  /** 공격 제국과 국경을 맞댄 다른 제국들. (없으면 남은 적 제국 전체로 폴백) */
  function candidateOwners(ownerByCountry, attackerId, stats) {
    stats = stats || ownerStats(ownerByCountry);
    var self = stats[attackerId];
    if (!self) return [];
    var set = {};
    self.territories.forEach(function (tid) {
      var c = BY_ID[tid];
      if (!c) return;
      c.nb.forEach(function (nid) {
        if (!hasOwn(ownerByCountry, nid)) return; // 이 지도에 없는 이웃 국가
        var o = ownerByCountry[nid];
        if (o !== attackerId) set[o] = true;
      });
    });
    var out = Object.keys(set).filter(function (o) { return stats[o] && stats[o].count > 0; });
    if (!out.length) {
      out = Object.keys(stats).filter(function (o) { return o !== attackerId; });
    }
    // 결정적 정렬: 영토 수 내림차순 → ID 오름차순
    out.sort(function (a, b) { return (stats[b].count - stats[a].count) || (a < b ? -1 : a > b ? 1 : 0); });
    return out;
  }

  /* ------------------------------------------------------------ 룰렛 1 (방향 화살표) */
  /** 화면 좌표(y 아래) 기준 0°=북, 시계방향 각도 */
  function compassBearing(fromX, fromY, toX, toY) {
    var dx = toX - fromX, dy = toY - fromY;
    var deg = Math.atan2(dx, -dy) * 180 / Math.PI;
    return (deg + 360) % 360;
  }

  function circularMean(angles) {
    var sx = 0, sy = 0;
    for (var i = 0; i < angles.length; i++) {
      var r = angles[i] * Math.PI / 180;
      sx += Math.cos(r); sy += Math.sin(r);
    }
    var d = Math.atan2(sy, sx) * 180 / Math.PI;
    return (d + 360) % 360;
  }

  /**
   * 룰렛 1 모델 — 공격 제국 중심에서 각 적 제국 중심으로 향하는 "실제 방향각"에 조각을 배치.
   *  · 적 제국이 8개 이하 → 적 제국 1개 = 조각 1개
   *  · 적 제국이 9개 이상(큰 제국 · 국경 없는 섬 제국이 남은 적 전체를 상대할 때) →
   *    방위 순서로 최대 8묶음(방향 조각)으로 묶어 조각 수를 항상 8개 이하로 유지.
   *    한 묶음 안에 여러 제국이 있으면 이 묶음에서 primary(가장 강한 제국)가 대표 라벨을 갖고,
   *    화살표가 멈춘 각도에서 방향이 가장 가까운 제국이 실제 공격 대상이 됩니다(targetInSlice).
   *  · 모든 조각이 빈틈없이 360°를 채우며 최소 폭(22°) 보장
   */
  function buildWheel1(ownerByCountry, attackerId, stats) {
    stats = stats || ownerStats(ownerByCountry);
    var attacker = stats[attackerId];
    if (!attacker) return null;
    var ids = candidateOwners(ownerByCountry, attackerId, stats);
    if (!ids.length) return null;
    var items = ids.map(function (eid) {
      var e = stats[eid];
      var c = BY_ID[eid];
      return {
        empireId: eid,
        code: c ? c.code : String(eid).slice(0, 3),
        bearing: compassBearing(attacker.cx, attacker.cy, e.cx, e.cy),
        count: e.count
      };
    });
    var groups;
    if (items.length <= MAX_SLICES) {
      groups = items.map(function (it) { return { angle: it.bearing, members: [it] }; });
    } else {
      var sortedItems = items.slice().sort(function (a, b) { return a.bearing - b.bearing; });
      var nItems = sortedItems.length;
      groups = [];
      var cursorIdx = 0;
      for (var bi = 0; bi < MAX_SLICES; bi++) {
        var cnt = Math.floor((bi + 1) * nItems / MAX_SLICES) - Math.floor(bi * nItems / MAX_SLICES);
        if (cnt <= 0) continue;
        var mem = sortedItems.slice(cursorIdx, cursorIdx + cnt);
        cursorIdx += cnt;
        groups.push({ angle: circularMean(mem.map(function (m) { return m.bearing; })), members: mem });
      }
    }
    groups.sort(function (a, b) { return a.angle - b.angle; });
    var m = groups.length;
    var raw = [];
    var i;
    if (m === 1) {
      raw.push(360);
    } else {
      for (i = 0; i < m; i++) {
        var prev = groups[(i - 1 + m) % m].angle;
        var next = groups[(i + 1) % m].angle;
        var dPrev = groups[i].angle - prev; if (dPrev <= 0) dPrev += 360;
        var dNext = next - groups[i].angle; if (dNext <= 0) dNext += 360;
        raw.push(dPrev / 2 + dNext / 2);
      }
    }
    var widths = raw.map(function (w) { return Math.max(w, MIN_SLICE_DEG); });
    var sum = 0; widths.forEach(function (w) { sum += w; });
    widths = widths.map(function (w) { return w * 360 / sum; });

    // 조각 중심이 실제 방향각과 최대한 일치하도록 전체 회전 오프셋(phi) 결정
    var acc = 0, baseCenters = [];
    for (i = 0; i < m; i++) { baseCenters.push(acc + widths[i] / 2); acc += widths[i]; }
    var diffs = [];
    for (i = 0; i < m; i++) diffs.push(norm360(groups[i].angle - baseCenters[i]));
    var phi = circularMean(diffs);

    var slices = [];
    var cursor = phi;
    for (i = 0; i < m; i++) {
      var w = widths[i];
      var start = norm360(cursor);
      cursor += w;
      var members = groups[i].members.slice().sort(function (a, b) { return (b.count - a.count) || (a.bearing - b.bearing); });
      var primary = members[0];
      slices.push({
        empireId: primary.empireId,
        code: primary.code,
        color: null, // 색은 각 클라이언트가 자기 지도 색 규칙으로 채웁니다
        count: primary.count,
        bearing: groups[i].angle,
        start: start,
        end: start + w,
        width: w,
        mid: norm360(start + w / 2),
        memberCount: members.length,
        members: members
      });
    }
    slices.sort(function (a, b) { return a.start - b.start; });
    var ac = BY_ID[attackerId];
    return {
      attackerId: attackerId,
      attackerCode: ac ? ac.code : String(attackerId),
      attackerCount: attacker.count,
      attackerCenter: { x: attacker.cx, y: attacker.cy },
      slices: slices,
      candidates: ids
    };
  }

  /** 화살표 각도가 속한 조각에서 실제 공격 대상 제국을 확정 (한 묶음에 여러 제국이면 방향이 가장 가까운 제국) */
  function targetInSlice(slice, angle) {
    if (!slice) return null;
    if (!slice.members || slice.members.length <= 1) return slice.empireId;
    var best = slice.members[0], bestD = Infinity;
    for (var i = 0; i < slice.members.length; i++) {
      var mb = slice.members[i];
      var d = norm360(angle - mb.bearing);
      if (d > 180) d = 360 - d;
      if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && mb.count > best.count)) { bestD = d; best = mb; }
    }
    return best.empireId;
  }

  /** 각도(0..360)가 속한 조각 */
  function sliceAt(slices, angle) {
    var a = norm360(angle);
    for (var i = 0; i < slices.length; i++) {
      var s = slices[i];
      var d = norm360(a - s.start);
      if (d < s.width || (i === slices.length - 1 && d <= s.width + 1e-9)) return s;
    }
    return slices[slices.length - 1];
  }

  /* ------------------------------------------------------------ 룰렛 2 (영토 비례 2분할) */
  /**
   * 영토 수 비율로 2분할: 앞 0..split = 공격자, 나머지 = 수비자.
   * 극단적인 비율(예: 1칸 vs 40칸)에서도 조각이 보이도록 5%~95% 로 제한하며,
   * 승패 판정도 "그려진 조각 비율(split)" 그대로 사용해 화살표가 멈춘 조각과 결과가 일치합니다.
   * 표시되는 %(pct)는 실제 영토 비율을 반올림한 값입니다.
   */
  function buildWheel2(attackerId, defenderId, attackerCount, defenderCount) {
    var total = attackerCount + defenderCount;
    var ratio = total > 0 ? attackerCount / total : 0.5;
    var clamped = Math.max(WHEEL2_MIN_PCT, Math.min(WHEEL2_MAX_PCT, ratio));
    var split = 360 * clamped;
    var pctA = total > 0 ? Math.round(100 * attackerCount / total) : 50;
    var ac = BY_ID[attackerId], dc = BY_ID[defenderId];
    return {
      split: split,
      clampedPct: Math.round(clamped * 100),
      attackerId: attackerId,
      defenderId: defenderId,
      attackerCode: ac ? ac.code : String(attackerId),
      defenderCode: dc ? dc.code : String(defenderId),
      attackerPct: pctA,
      defenderPct: 100 - pctA,
      attackerCount: attackerCount,
      defenderCount: defenderCount,
      slices: [
        { empireId: attackerId, code: ac ? ac.code : String(attackerId), start: 0, end: split, width: split, mid: split / 2, pct: pctA, count: attackerCount },
        { empireId: defenderId, code: dc ? dc.code : String(defenderId), start: split, end: 360, width: 360 - split, mid: split + (360 - split) / 2, pct: 100 - pctA, count: defenderCount }
      ]
    };
  }

  /* ------------------------------------------------------------ 게임 상태 */
  /** 지도 전체를 "각 나라가 자기 땅만 소유"한 상태로 초기화 */
  function createInitialOwners(mapKey) {
    var owners = {};
    (listCountries(mapKey) || []).forEach(function (c) { owners[c.id] = c.id; });
    return owners;
  }

  /**
   * 새 대전 상태(순수 데이터) 생성.
   * players: { p1: {name, countryId}, p2: {name, countryId} }
   */
  function createState(mapKey, p1, p2) {
    mapKey = isValidMapKey(mapKey) ? mapKey : 'world';
    var n1 = normName(p1 && p1.name, '플레이어 1');
    var n2 = normName(p2 && p2.name, '플레이어 2');
    var c1 = p1 && p1.countryId ? String(p1.countryId) : null;
    var c2 = p2 && p2.countryId ? String(p2.countryId) : null;
    if (c1 && !countryInMap(mapKey, c1)) c1 = null;
    if (c2 && !countryInMap(mapKey, c2)) c2 = null;
    var meta = {};
    if (c1) meta[c1] = { seat: 1, name: n1 };
    if (c2) meta[c2] = { seat: 2, name: n2 };
    return {
      mapKey: mapKey,
      players: {
        p1: { name: n1, countryId: c1 },
        p2: { name: n2, countryId: c2 }
      },
      ownerByCountry: createInitialOwners(mapKey),
      ownerMeta: meta,
      retriesLeft: createRetries(),
      turn: 1,
      currentOwnerId: c1,
      turnCount: 0,
      phase: 'playing',
      winnerId: null,
      winnerSlot: null,
      eliminated: [],
      eventSeq: 0,
      lastEvent: null
    };
  }

  /** 로컬(한 화면 2인) 다음 공격자: 두 사람 생존 → 번갈아, 한 명만 생존 → 65% 그 사람 / 아니면 무작위 세력 */
  function pickLocalNext(remaining, state, rand) {
    rand = rand || Math.random;
    var p1Id = state.players.p1.countryId, p2Id = state.players.p2.countryId;
    var aliveHumans = remaining.filter(function (o) { return o === p1Id || o === p2Id; });
    if (aliveHumans.length === 2) return state.currentOwnerId === p1Id ? p2Id : p1Id;
    if (aliveHumans.length === 1 && rand() < 0.65) return aliveHumans[0];
    var idx = Math.min(remaining.length - 1, Math.floor(rand() * remaining.length));
    return remaining[idx < 0 ? 0 : idx];
  }

  /**
   * 스핀 결과를 각도가 정해진 뒤 계산하는 순수 함수.
   * mode: 'local' | 'online'
   * 반환: { state: 다음상태, event: 이벤트 } 또는 null
   *
   * 규칙(기존 로컬 게임 그대로):
   *  · 룰렛1 → 화살표 각도(angle1)가 가리킨 적 제국이 공격 대상
   *  · 룰렛2 → 공격 제국 vs 대상 제국의 영토 수 비율 2분할, 화살표 각도(angle2)가 승자 결정
   *  · 진 쪽 제국의 영토 "전체"를 이긴 쪽이 흡수 (제국 하나가 사라짐)
   *  · 모든 지도에서 소유 제국이 1개만 남으면 종료
   *  · online: 공격 차례는 생존한 사람 사이를 번갈아 오감. 한 명만 남으면 계속 그 사람 차례.
   *            두 사람 모두 탈락하면 남은 제국 중 가장 큰 세력을 우승 제국으로 표시하고 종료(무승부).
   */
  function playSpin(state, angle1, angle2, now, mode, eventId, rand) {
    if (!state || state.phase !== 'playing') return null;
    rand = rand || Math.random;
    mode = mode === 'online' ? 'online' : 'local';
    var owners = state.ownerByCountry || {};
    var attackerId = state.currentOwnerId;
    var stats = ownerStats(owners);
    if (!stats[attackerId]) return null;

    var wheel1 = buildWheel1(owners, attackerId, stats);
    if (!wheel1 || !wheel1.slices.length) return null;
    var targetId = targetInSlice(sliceAt(wheel1.slices, angle1), angle1);
    var attackerCount = stats[attackerId].count;
    var targetCount = stats[targetId].count;
    var wheel2 = buildWheel2(attackerId, targetId, attackerCount, targetCount);
    var attackerWon = angle2 < wheel2.split;
    var winnerId = attackerWon ? attackerId : targetId;
    var loserId = attackerWon ? targetId : attackerId;

    var nextOwners = {};
    Object.keys(owners).forEach(function (cid) { nextOwners[cid] = owners[cid]; });
    var transferred = stats[loserId].territories.slice();
    transferred.forEach(function (cid) { nextOwners[cid] = winnerId; });

    var after = ownerStats(nextOwners);
    var remaining = Object.keys(after);
    var p1Id = state.players.p1.countryId, p2Id = state.players.p2.countryId;
    var prevAttackerSlot = 0;
    if (attackerId === p1Id) prevAttackerSlot = 1;
    else if (attackerId === p2Id) prevAttackerSlot = 2;

    var nextPlayers = {
      p1: { name: state.players.p1.name, countryId: p1Id },
      p2: { name: state.players.p2.name, countryId: p2Id }
    };
    var nextMeta = {};
    Object.keys(state.ownerMeta || {}).forEach(function (k) {
      var m = state.ownerMeta[k] || {};
      nextMeta[k] = { seat: m.seat, name: m.name };
    });
    var nextRetries = normalizeRetries(state.retriesLeft);
    var elimBefore = Array.isArray(state.eliminated) ? state.eliminated.slice() : [];
    var eliminatedNow = [];
    var revivedNow = [];

    function pickRandom(list) {
      if (!list || !list.length) return null;
      var idx = Math.floor(rand() * list.length);
      if (!(idx >= 0)) idx = 0;
      if (idx >= list.length) idx = list.length - 1;
      return list[idx];
    }

    // 탈락 판정보다 먼저: 재도전 기회가 남아 있으면 새 나라로 즉시 부활
    ['p1', 'p2'].forEach(function (pKey) {
      var slot = pKey === 'p1' ? 1 : 2;
      var oldId = nextPlayers[pKey].countryId;
      if (!oldId || after[oldId] || elimBefore.indexOf(slot) >= 0) return;
      if (nextRetries[pKey] > 0) {
        var otherKey = pKey === 'p1' ? 'p2' : 'p1';
        var otherId = nextPlayers[otherKey].countryId;
        var newCountryId = null;
        var source = null;

        // 1순위: 살아 있는 중립 제국(두 플레이어 소유가 아닌 제국) 중 영토가 가장 작은 제국
        var neutralIds = Object.keys(after).filter(function (oid) {
          return oid !== nextPlayers.p1.countryId && oid !== nextPlayers.p2.countryId;
        });
        if (neutralIds.length) {
          var minCount = Infinity;
          neutralIds.forEach(function (oid) {
            if (after[oid].count < minCount) minCount = after[oid].count;
          });
          var smallest = neutralIds.filter(function (oid) { return after[oid].count === minCount; });
          smallest.sort();
          newCountryId = pickRandom(smallest);
          source = 'neutral';
        } else if (otherId && after[otherId] && after[otherId].count >= 2) {
          // 2순위: 중립 제국 없이 상대가 지도 전체(≥2칸)를 차지 → 상대 영토 1칸을 분리해 복구
          var otherTerritories = after[otherId].territories.filter(function (cid) { return cid !== otherId; });
          if (oldId && oldId !== otherId && nextOwners[oldId] === otherId) {
            newCountryId = oldId;
          } else {
            otherTerritories.sort();
            newCountryId = pickRandom(otherTerritories);
          }
          if (newCountryId) {
            nextOwners[newCountryId] = newCountryId;
            source = 'split';
          }
        }

        if (newCountryId) {
          nextRetries[pKey] -= 1;
          nextPlayers[pKey].countryId = newCountryId;
          if (oldId !== newCountryId && nextMeta[oldId] && nextMeta[oldId].seat === slot) {
            delete nextMeta[oldId];
          }
          nextMeta[newCountryId] = { seat: slot, name: nextPlayers[pKey].name };
          revivedNow.push({
            slot: slot,
            name: nextPlayers[pKey].name,
            oldCountryId: oldId,
            newCountryId: newCountryId,
            retriesLeft: nextRetries[pKey],
            source: source
          });
          after = ownerStats(nextOwners);
          remaining = Object.keys(after);
          return;
        }
      }
      if (elimBefore.indexOf(slot) < 0) {
        elimBefore.push(slot);
        eliminatedNow.push(slot);
      }
    });

    p1Id = nextPlayers.p1.countryId;
    p2Id = nextPlayers.p2.countryId;
    after = ownerStats(nextOwners);
    remaining = Object.keys(after);
    var p1Alive = !!(p1Id && after[p1Id]);
    var p2Alive = !!(p2Id && after[p2Id]);
    var winnerAfterSpin = after[winnerId] ? after[winnerId].count : 0;
    var loserAfterSpin = after[loserId] ? after[loserId].count : 0;

    var t = typeof now === 'number' ? now : Date.now();
    var nextPhase = 'playing';
    var nextTurn = state.turn;
    var nextCurrent = null;
    var winnerNation = null;
    var winnerSlot = null;
    var neutralSimSpins = 0;

    if (remaining.length <= 1) {
      nextPhase = 'finished';
      winnerNation = remaining[0] || winnerId;
      if (winnerNation === p1Id) winnerSlot = 1;
      else if (winnerNation === p2Id) winnerSlot = 2;
      nextTurn = null;
      nextCurrent = null;
    } else if (mode === 'online') {
      var alive = [];
      if (p1Alive) alive.push(1);
      if (p2Alive) alive.push(2);
      if (!alive.length) {
        // 두 사람 모두 탈락 → 남은 중립 제국들의 전쟁을 서버에서 즉시 시뮬레이션해
        // 최후의 1개국(세계를 지배한 나라)을 가립니다. (게임이 멈추지 않음)
        var sim = simulateNeutralFinish(nextOwners, rand);
        nextOwners = sim.owners;
        after = ownerStats(nextOwners);
        neutralSimSpins = sim.spins;
        nextPhase = 'finished';
        winnerNation = sim.winnerId;
        winnerSlot = null;
        nextTurn = null;
        nextCurrent = null;
      } else if (alive.length === 1) {
        nextTurn = alive[0];
        nextCurrent = nextPlayers['p' + nextTurn].countryId;
      } else {
        nextTurn = (state.turn === 1) ? 2 : 1;
        nextCurrent = nextPlayers['p' + nextTurn].countryId;
      }
    } else {
      // 로컬: 방금 공격한 좌석 기준으로 교대하되, 부활로 countryId 가 바뀌어도 차례가 유지되게
      var pickState = {
        players: nextPlayers,
        currentOwnerId: prevAttackerSlot === 1 ? nextPlayers.p1.countryId
          : (prevAttackerSlot === 2 ? nextPlayers.p2.countryId : null)
      };
      nextCurrent = pickLocalNext(remaining, pickState, rand);
    }

    var turnCount = (state.turnCount || 0) + 1;
    var eventSeq = (state.eventSeq || 0) + 1;
    var ev = {
      eventId: eventId || ('ev-' + eventSeq + '-' + t.toString(36)),
      seq: eventSeq,
      type: 'spin',
      ts: t,
      attackerId: attackerId,
      targetId: targetId,
      angle1: angle1,
      angle2: angle2,
      wheel1: wheel1,
      wheel2: wheel2,
      attackerWon: attackerWon,
      winnerId: winnerId,
      loserId: loserId,
      transferred: transferred,
      attackerBefore: attackerCount,
      targetBefore: targetCount,
      winnerBefore: stats[winnerId].count,
      winnerAfter: winnerAfterSpin,
      loserBefore: stats[loserId].count,
      loserAfter: loserAfterSpin,
      loserEliminated: !after[loserId],
      eliminated: elimBefore,          // 누적 진짜 탈락 좌석
      eliminatedNow: eliminatedNow,    // 이번 스핀에서 새로 진짜 탈락한 좌석
      revivedNow: revivedNow,          // 이번 스핀에서 재도전으로 부활한 좌석
      retriesLeft: { p1: nextRetries.p1, p2: nextRetries.p2 },
      turn: nextTurn,                  // online: 다음 차례 좌석(1|2|null)
      currentOwnerId: nextCurrent,     // 다음 공격 제국 ID
      finished: nextPhase === 'finished',
      winnerSlot: winnerSlot,
      winnerNationId: winnerNation,
      neutralSimSpins: neutralSimSpins,
      // 두 사람 모두 탈락해 중립 전쟁을 시뮬레이션했거나 부활로 지도 소유가 바뀐 경우: 최종 지도 소유 상태
      finalOwners: (neutralSimSpins > 0 || revivedNow.length > 0) ? nextOwners : null
    };

    var nextState = {
      mapKey: state.mapKey,
      players: nextPlayers,
      ownerByCountry: nextOwners,
      ownerMeta: nextMeta,
      retriesLeft: { p1: nextRetries.p1, p2: nextRetries.p2 },
      turn: nextTurn,
      currentOwnerId: nextCurrent,
      turnCount: turnCount,
      phase: nextPhase,
      winnerId: winnerNation,
      winnerSlot: winnerSlot,
      eliminated: elimBefore,
      eventSeq: eventSeq,
      lastEvent: ev
    };
    return { state: nextState, event: ev };
  }

  /**
   * 두 사람 모두 탈락한 온라인 대전에서 남은 중립 제국끼리 최후의 1개국이 될 때까지
   * 즉시 시뮬레이션합니다. (각 스핀은 실제 룰렛 1·2 와 같은 규칙)
   */
  function simulateNeutralFinish(owners, rand) {
    rand = rand || Math.random;
    var cur = {};
    Object.keys(owners).forEach(function (cid) { cur[cid] = owners[cid]; });
    var stats = ownerStats(cur);
    var ids = Object.keys(stats);
    var spins = 0;
    while (ids.length > 1 && spins < 600) {
      var atk = ids[Math.min(ids.length - 1, Math.floor(rand() * ids.length))];
      var w1 = buildWheel1(cur, atk, stats);
      if (!w1 || !w1.slices.length) break;
      var a1 = rand() * 360;
      var target = targetInSlice(sliceAt(w1.slices, a1), a1);
      var w2 = buildWheel2(atk, target, stats[atk].count, stats[target].count);
      var a2 = rand() * 360;
      var winner = a2 < w2.split ? atk : target;
      var loser = winner === atk ? target : atk;
      stats[loser].territories.forEach(function (cid) { cur[cid] = winner; });
      var wc = stats[winner], lc = stats[loser];
      wc.cx = (wc.cx * wc.count + lc.cx * lc.count) / (wc.count + lc.count);
      wc.cy = (wc.cy * wc.count + lc.cy * lc.count) / (wc.count + lc.count);
      wc.count += lc.count;
      wc.territories = wc.territories.concat(lc.territories);
      delete stats[loser];
      ids = Object.keys(stats);
      spins += 1;
    }
    return { owners: cur, winnerId: ids[0] || null, spins: spins };
  }

  /** 0..1 난수 생성기로 두 각도를 뽑아 playSpin 실행 */
  function spin(state, rand, now, mode, eventId) {
    rand = rand || Math.random;
    var angle1 = Math.floor(rand() * 36000) / 100;
    if (angle1 >= 360) angle1 = 359.99;
    var angle2 = Math.floor(rand() * 36000) / 100;
    if (angle2 >= 360) angle2 = 359.99;
    return playSpin(state, angle1, angle2, typeof now === 'number' ? now : Date.now(), mode || 'local', eventId, rand);
  }

  /* ------------------------------------------------------------ 내보내기 */
  var Core = {
    KO_NAMES: KO_NAMES,
    COUNTRIES: COUNTRIES,
    REGION_SETS: REGION_SETS,
    MAP_META: MAP_META,
    MAP_KEYS: MAP_KEYS,
    COMPASS: COMPASS,
    MIN_SLICE_DEG: MIN_SLICE_DEG,
    MAX_SLICES: MAX_SLICES,
    WHEEL2_MIN_PCT: WHEEL2_MIN_PCT,
    WHEEL2_MAX_PCT: WHEEL2_MAX_PCT,
    MAX_RETRIES: MAX_RETRIES,
    MAX_NAME_LEN: MAX_NAME_LEN,
    normalizeRetries: normalizeRetries,
    createRetries: createRetries,
    clone: clone,
    normName: normName,
    normRoomCode: normRoomCode,
    isValidRoomCode: isValidRoomCode,
    norm360: norm360,
    isValidMapKey: isValidMapKey,
    regionSet: regionSet,
    listCountries: listCountries,
    countryInMap: countryInMap,
    byId: byId,
    defaultStarts: defaultStarts,
    ownerStats: ownerStats,
    candidateOwners: candidateOwners,
    compassBearing: compassBearing,
    buildWheel1: buildWheel1,
    buildWheel2: buildWheel2,
    sliceAt: sliceAt,
    targetInSlice: targetInSlice,
    simulateNeutralFinish: simulateNeutralFinish,
    createInitialOwners: createInitialOwners,
    createState: createState,
    playSpin: playSpin,
    spin: spin
  };

  global.RWWCore = Core;
})(typeof globalThis !== 'undefined' ? globalThis : this);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = (typeof globalThis !== 'undefined' ? globalThis : this).RWWCore || module.exports;
}
