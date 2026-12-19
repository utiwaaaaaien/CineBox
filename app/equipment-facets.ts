import type { CanonicalEquipmentRecord as Equipment } from "./equipment-catalog.canonical";
import { equipmentCardData } from "./equipment-card-data.generated.ts";

type Facets = Record<string, string[]>;
type Rules = readonly [RegExp, string][];

// First match is the primary use for replacements. Match the named product before
// trying its old, sometimes overly broad, subcategory.
function primary(text: string, rules: Rules): string[] {
  const match = rules.find(([pattern]) => pattern.test(text));
  return match ? [match[1]] : [];
}

function spec(item: Equipment, label: RegExp) {
  return equipmentCardData[item.id]?.technicalSpecs.find(s => s.scope === "model" && label.test(s.label))?.value ?? "";
}

function mounts(item: Equipment) {
  // "unknown" explicitly includes rehoused lenses with several possible mounts.
  if (item.lensMount === "unknown") return [];
  if (item.lensMount) return [item.lensMount === "fixed" ? "固定镜头" : item.lensMount];
  const mount = spec(item, /^(库存卡口|原厂卡口|卡口|原生卡口)$/).replace(/ LDS-1$/, "");
  if (mount && /^(PL|LPL|EF|RF|E|L|MFT|Leica M)$/.test(mount)) return [mount];
  const named = item.name.match(/\b(LPL|PL|EF|RF|E|MFT)(?:口|卡口|\s+Mount\b|$)/i);
  return named ? [named[1].toUpperCase()] : [];
}

// Keep the rehousing company as the rental brand. Only use an explicitly
// identified optical family when offering an original-brand filter.
const optics: Rules = [
  [/^Canon /i, "佳能 Canon"], [/^Nikkor /i, "尼康 Nikon"], [/^(Carl )?Zeiss /i, "蔡司 ZEISS"],
  [/^Leica /i, "徕卡 Leica"], [/^Laowa\b/i, "老蛙 LAOWA"], [/^Voigtländer /i, "福伦达 Voigtländer"],
  [/^Olympus /i, "奥林巴斯 Olympus"], [/^Pentax /i, "宾得 Pentax"], [/^Mamiya /i, "玛米亚 Mamiya"],
  [/^Yashica /i, "雅西卡 Yashica"],
];

function lens(item: Equipment): Facets {
  const name = item.name.normalize("NFKC");
  const model = spec(item, /^(焦距|焦距范围|库存焦段)$/);
  const range = (model || name).match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*mm\b/i);
  // An explicit list takes priority over a single card value. A series range
  // never describes which focal lengths are included in a rental kit.
  const list = name.match(/\d+(?:\.\d+)?(?:\s*(?:mm)?\s*[/、]\s*\d+(?:\.\d+)?){2,}/i)?.[0];
  const many = model.includes("/") ? model : list;
  const single = (model || name).match(/(\d+(?:\.\d+)?)\s*(?:r|-n)?\s*mm\b/i)?.[1]
    ?? name.match(/(?<![\d.a-z])(\d+(?:\.\d+)?)R?\s*(?=移轴|微距|macro\b|[TF]\d)/i)?.[1]
    ?? name.match(/\bFD(\d+)\/0\.95/i)?.[1];
  const focal = many ? (many.match(/\d+(?:\.\d+)?/g) ?? []).map(mm => mm + "mm")
    : range ? [range[1] + "-" + range[2] + "mm"] : single ? [single + "mm"] : [];
  const set = /^(组|套)$/.test(item.unit) || /基本组|定焦组|镜头组|套组/.test(name);
  const use: string[] = [];
  const text = name + " " + item.subcategory;
  if (/增倍镜|增距镜|extender/i.test(text)) return { 用途: ["增倍镜"], 焦距: [], 卡口: mounts(item), 配置: [] };
  if (range || /变焦|\bzoom\b/i.test(text)) use.push("变焦镜头");
  else if (single || /定焦|prime|CP\.2镜头基本组|S4\/i|SP基本组|Canon FD\d+\//i.test(text)) use.push("定焦镜头");
  if (/变形|anamorphic/i.test(text) || spec(item, /^变形压缩比$/) ||
      item.aliases?.some(alias => /变形宽银幕|\banamorphic\b/i.test(alias))) use.push("变形宽银幕");
  if (/探针|probe|Pro2be|Revolution|T-REX/i.test(text)) use.push("探针镜头");
  if (/微距|百微|macro/i.test(text)) use.push("微距镜头");
  if (/鱼眼|fisheye/i.test(text)) use.push("鱼眼镜头");
  if (/移轴|tilt.shift/i.test(text)) use.push("移轴镜头");
  if (/潜望|Cine PL-PL/i.test(text)) use.push("潜望镜头");
  const configuration = set ? ["套组"] : many ? ["多焦段记录"] : /^(颗|支)$/.test(item.unit) ? ["单颗"] : [];
  if (/改装|改口|\bTLS\b|Rehouse/i.test(text) || item.brand === "Ying Ding") configuration.push("改装");
  const aperture = spec(item, /^光圈$/).replace(/^f\/?/i, "F");
  const format = spec(item, /^(设计画幅|库存画幅)$/);
  return {
    用途: use, 焦距: focal, 卡口: mounts(item), 配置: configuration,
    光圈: aperture ? [aperture] : [], 画幅: format ? [format] : [],
    ...(item.brand === "Ying Ding" ? { 原镜品牌: primary(item.series || "", optics) } : {}),
  };
}

function dimensions(text: string) {
  const size = text.match(/(\d+(?:\.\d+)?)\s*([’′'″"]|cm)?\s*[x×*]\s*(\d+(?:\.\d+)?)\s*([’′'″"]|cm)?(?![\d.])/i);
  if (!size) return [];
  const unit = size[2] || size[4];
  return [size[1] + "×" + size[3] + (unit === "cm" ? " cm" : "")];
}

const filterRules: Rules = [
  [/^Schneider 138mm [\d/]+$/i, "138mm 圆形滤镜"],
  [/渐变|Grad\b|\b(SE|HE)\b|CLR\//i, "渐变滤镜"],
  [/IRND/i, "IRND"],
  [/ND|减光/i, "ND"],
  [/偏振|pola|\b(POL|C?PL)\b/i, "偏振镜"],
  [/close up|diopter|放大镜|分裂|近摄|Schneider 138mm/i, "近摄与分裂"],
  [/Clear Filter|Filter Clear|保护镜/i, "保护镜"],
  [/拉丝|streak/i, "拉丝滤镜"],
  [/Satin Blue|Clear Satin|Satin\(Side/i, "特效滤镜"],
  [/柔|pro.mis|soft|diffusion|fog|glimmer|pearlescent|black (magic|satin|frost)|contrast/i, "柔化滤镜"],
  [/星光|特效|万花筒|孔雀|炫光镜|peacock|colorful effect|star filter/i, "特效滤镜"],
  [/稻草|橙色|珊瑚|烟草|suede|chocolate|coral|tobacco|sepia|straw|tangerine|tangore|day for night|gold|yellow light/i, "调色滤镜"],
];

function filter(item: Equipment): Facets {
  const use = primary(item.name, filterRules);
  if (/ND\/GD\/pol/i.test(item.name)) use.push("渐变滤镜", "偏振镜");
  const sizeText = spec(item, /^(滤镜尺寸|尺寸)$/) || item.name;
  const size = /138\s*mm/i.test(sizeText) ? ["138mm"] : dimensions(sizeText);
  const densities = spec(item, /^(ND密度档位|光学密度)$/);
  const listed = item.name.match(/(\d+(?:\/\d+)?(?:\s*[,、]\s*\d+(?:\/\d+)?)+)(?:\s+Filter)?$/i)?.[1];
  const grade = spec(item, /^密度\/等级$/) || item.name.match(/\s(\d+(?:\/\d+)?)#?$/)?.[1];
  // Keep unqualified inventory numbers distinct from optical densities.
  const levels = /^\d+\.\d+(?:、\d+\.\d+)*$/.test(densities) ? densities.split("、").map(v => "ND " + v)
    : use[0] !== "柔化滤镜" ? []
    : listed ? listed.split(/\s*[,、]\s*/)
    : grade && /^\d+(?:\/\d+)?$/.test(grade) ? [grade] : [];
  const option = item.filterOption;
  if (option && option.kind !== "光学密度") {
    const { kind, value } = option;
    const extra: Facets = kind === "宽度" ? { 宽度: [value + "mm"] }
      : kind === "屈光度" ? { 屈光度: ["+" + value + " D"] }
      : kind === "原标号" ? { 原标号: [value] } : {};
    return { 用途: use, 尺寸: size, 等级: kind === "密度/等级" ? [value] : [], ...extra };
  }
  return { 用途: use, 尺寸: size, 等级: levels };
}

const camera: Rules = [
  [/Mavic|无人机/i, "航拍"],
  [/全景/, "全景相机"],
  [/高速|Phantom/, "高速摄影机"],
  [/运动|Osmo Action/, "运动相机"],
  [/Osmo Pocket/, "口袋云台相机"],
  [/广播/, "广播摄像机"],
  [/单反/, "单反相机"],
  [/电影|ILME-FX|RED HELIUM/, "电影摄影机"],
  [/微单|无反|混合/, "微单相机"],
];

const lights: Rules = [
  [/配电|供电|插排|发电机/, "供电与配电"],
  [/调光|控制|DMX|WIRELESS SYSTEM/i, "调光与控制"],
  [/框架蝶布/, "框架与蝶布"],
  [/Cart\b|篮/, "运输与收纳"],
  [/灯腿|灯架|魔术腿|04腿/, "灯架"],
  [/卡具|索具|桁架|铝管|脚手架|沙袋|Hanging Cage/, "夹具与支撑"],
  [/旗|米菠萝|束光筒/, "控光附件"],
  [/镝灯|HMI/, "HMI 镝灯"],
  [/钨丝/, "钨丝灯"],
  [/棒灯|灯管|Tube|Omnibar|INFINIBAR/i, "灯管与棒灯"],
  [/Bank\b|Single\b|荧光灯|排灯/i, "排灯与单管灯"],
  [/LED|SkyPanel|L[57]-C|LUXED|LUXBEAM|Vortex|Evoke|ROLLFLEX|amaran (Halo|Ray)|Quik(Beam|Spot)|DMG|Celeb IKON|Diva Lux|MIMIK|小布灯|LMAT|FOCUS 2000/i, "LED 灯具"],
  [/Aputure (光风暴|STORM|Electro Storm|NOVA|Accent|INFINIMAT|MC|1200D|300D)|NANLITE (FC|FS|Forza|RGB 板灯)/i, "LED 灯具"],
  [/气垫灯|闪电灯|Jem Ball|Umbrella|Strikes|Lingthing|SoftSun|特图利/i, "其他灯具"],
];

const grip: Rules = [
  [/Master Wheels/i, "遥控系统"],
  [/Horizontal Ruler|水平尺/i, "测量工具"],
  [/Ninebot/i, "移动平台"],
  [/减震|车载|车拍|吸盘|suction|car mount|Black Arm|N2|SHOX|Russian ARM|Shaking/i, "车拍与减震"],
  [/遥控头|remote head|Flight Head/i, "遥控头"],
  [/滑轨|slider|Bangi|rotary slide|电动轨/i, "滑轨"],
  [/gas riser|增高柱|脚架撑杆|spreader|Bowl Base/i, "支撑与安装"],
  [/轨道车|道莱车|潘瑟移动车|Skater Mini|气压立柱车/i, "轨道车"],
  [/轨道|地轨|直轨|弯轨/i, "轨道"],
  [/伸缩炮|伸缩摇臂|telescopic/i, "伸缩炮"],
  [/摇臂|GF8炮|GFM 7[58]00|jib|crane/i, "摇臂"],
  [/辅助减重|减重支撑|鱼钩|ready\s*rig|easyrig|铁甲战士|弹弓/i, "辅助减重"],
  [/斯坦尼康|稳定器|steadicam|ronin|DJI .*RS \d/i, "稳定器"],
  [/肩架|shoulder/i, "肩架"],
  [/液压云台|fluid head|dutch head|tango|gear head|Lambda|F7 |pan\/tilt|云台(?!与脚架)|MAXIMA 40KG|120EX|ARRI Head 2|air cushion head/i, "云台"],
  [/脚架|tripod|高低脚/i, "脚架"],
  [/机械臂|飞猫|旋转自拍/, "特种运动系统"],
  [/板车|黄包车|平衡车|皮轮车|摄影车/, "移动车"],
  [/移动类附件|支撑|脚手架|绑带|木楔|Ruler|Block|Pancake|帽|翘板|立柱|头盔|转接|支架/i, "支撑与安装"],
];

const accessories: Rules = [
  [/Force Pro/i, "遥控系统"],
  [/遮光斗|Matte Box|遮光旗/i, "遮光斗与遮光旗"],
  [/电池|battery|供电/i, "供电"],
  [/读卡器|\breader\b|USB 3\.0|Lexar CODEX/i, "读卡器"],
  [/card|SSD|CODEX|储存|存储/i, "存储介质"],
  [/变焦|zoom/i, "变焦控制"],
  [/LDS-DOF/i, "对焦辅助"],
  [/UDM-1|range finder/i, "测距仪"],
  [/跟焦|FF-[45]|Focus|SXU-1|Wireless Compact Unit|Compact ONE/i, "跟焦器"],
  [/快装|魔术手臂|支撑|脚架|支架|撑杆|Spreader|Bowl Base/i, "支撑与安装"],
  [/Shogun/i, "监视录机"],
  [/录音机/, "录音机"],
  [/防雨|潜水|雨刷|Wiper|山羊皮/i, "防护与清洁"],
  [/取景|目镜|viewfinder|MVF|DVF|Eyecup/i, "取景器"],
  [/通话|headset/i, "无线通话"],
  [/Trolley|马鞍袋/i, "运输与收纳"],
  [/机身套件|分体套件|模块延长线|背包|头盔|Split|cable|WRS|swimming ring/i, "机身附件"],
  [/分裂镜|黑魔法|ND\/GD|VariND/i, "滤镜系统"],
];

const monitors: Rules = [
  [/题字器|提词器|teleprompter/i, "提词器"],
  [/云监看|NBOX/i, "云监看"],
  [/支架|stand|car\b|Trolley/i, "支架与推车"],
  [/interphone|walkie-talkie|通话/i, "无线通话"],
  [/图传$|transmitter|wireless video|transmission|无线图传/i, "无线图传"],
  [/录机|记录仪|Shogun|PIX-E/i, "监视录机"],
  [/无线监视|wireless monitor|无线小监|CINE8|暴风 058/i, "无线监视器"],
  [/大监|导演监|\b(17|18\.2|24\.6|24|25)[′″"]/i, "导演监视器"],
  [/小监|机头|机顶|Touch Screen|\b[57](\.\d+)?[′″"]|VFM-/i, "机头监视器"],
  [/雨刷|罩|导演椅|题字器|监看附件|视频增强器/i, "监看附件"],
  [/监视器|Monitor/i, "监视器"],
];

const audio: Rules = [
  [/时码/, "时码同步"],
  [/录音机|R-44|ZOOM (H6|F8)/i, "录音机"],
  [/发射器/, "无线发射器"],
  [/无线|UWP-|小蜜蜂/, "无线麦克风"],
  [/领夹/, "领夹麦克风"],
  [/机头|VideoMic|机上/i, "机头麦克风"],
  [/枪型|416\s*话筒/, "枪型麦克风"],
];

const other: Rules = [
  [/直播|切换台|采集卡/, "直播与采集"],
  [/NBOX|云监看/, "云监看"],
  [/对讲|通话|Interphone|walkie-talkie/i, "无线通话"],
  [/胶带/, "消耗品"],
  [/运输|器材车/, "运输"],
  [/苹果箱|烟机|鼓风机|头盔/, "现场辅助"],
];

export function equipmentFacets(item: Equipment): Facets {
  const text = item.name + " " + item.subcategory;
  switch (item.category) {
    case "镜头": return lens(item);
    case "滤镜": return filter(item);
    case "摄影机": return { 用途: primary(text, camera), 卡口: mounts(item) };
    case "灯光器材": {
      const length = item.name.match(/(\d+)\s*(?:ft\b|尺|’)(?:\s*(\d+)\s*(?:排|Bank))?/i);
      const size = /框架蝶布|灯具|气垫灯|NOVA|INFINIMAT|LED/.test(text) ? dimensions(item.name) : [];
      if (!size.length && length) size.push(length[1] + "尺" + (length[2] ? length[2] + "排" : ""));
      return { 用途: primary(text, lights), 尺寸: size };
    }
    case "摄影机附件": {
      const use = primary(text, accessories);
      return { 用途: use.length ? use : primary(text, grip) };
    }
    case "监看": {
      const use = primary(text, monitors);
      const inches = item.name.match(/(\d+(?:\.\d+)?)\s*(?:英寸|寸|″|′′|")/);
      return { 用途: use, 尺寸: inches ? [inches[1] + "″"] : [] };
    }
    case "移动器材": return { 用途: primary(text, grip) };
    case "录音器材": {
      const use = primary(text, audio);
      if (use[0] === "无线麦克风" && /领夹|小蜜蜂|UWP-/.test(text)) use.push("领夹麦克风");
      if (use[0] === "机头麦克风" && /枪型/.test(text)) use.push("枪型麦克风");
      return { 用途: use };
    }
    case "其他": return { 用途: primary(text, other) };
    default: return { 用途: [] };
  }
}
