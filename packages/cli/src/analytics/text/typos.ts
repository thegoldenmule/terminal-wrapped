/**
 * Typo detection shared by Claude + GitHub sources. No dependencies.
 */
export interface TypoHit { typo: string; fix: string; index: number }

/** Curated common-typo map (lowercase typo -> correction), ~200+ entries. */
export const TYPOS: Record<string, string> = {
  // --- everyday English ---
  teh: 'the', hte: 'the', adn: 'and', nad: 'and', taht: 'that', thta: 'that', waht: 'what', whta: 'what',
  jsut: 'just', juts: 'just', becuase: 'because', becasue: 'because', beacuse: 'because', becaues: 'because',
  recieve: 'receive', recieved: 'received', reciever: 'receiver', seperate: 'separate', seperately: 'separately',
  definately: 'definitely', definatly: 'definitely', defintely: 'definitely', occured: 'occurred',
  occuring: 'occurring', occurence: 'occurrence', wierd: 'weird', accross: 'across', adress: 'address',
  untill: 'until', wich: 'which', whcih: 'which', whihc: 'which', thier: 'their', recomend: 'recommend',
  reccomend: 'recommend', refrence: 'reference', refernce: 'reference', exmaple: 'example', exapmle: 'example',
  thign: 'thing', thigns: 'things', tihs: 'this', htis: 'this', thsi: 'this', yuo: 'you', yoru: 'your',
  cna: 'can', acheive: 'achieve', achive: 'achieve', aquire: 'acquire', beleive: 'believe', belive: 'believe',
  calender: 'calendar', concious: 'conscious', embarass: 'embarrass', embarassing: 'embarrassing',
  existance: 'existence', finaly: 'finally', foriegn: 'foreign', freind: 'friend', goverment: 'government',
  gaurd: 'guard', gaurantee: 'guarantee', guarentee: 'guarantee', garantee: 'guarantee', happend: 'happened',
  immediatly: 'immediately', independant: 'independent', knowlege: 'knowledge', libary: 'library',
  liek: 'like', maintainance: 'maintenance', maintenence: 'maintenance', neccessary: 'necessary',
  necesary: 'necessary', neccesary: 'necessary', noticable: 'noticeable', ocasion: 'occasion',
  occassion: 'occasion', persistant: 'persistent', prefered: 'preferred', privelege: 'privilege',
  priviledge: 'privilege', probaly: 'probably', probabaly: 'probably', publically: 'publicly', realy: 'really',
  relevent: 'relevant', remeber: 'remember', rember: 'remember', sentance: 'sentence', shoudl: 'should',
  shoud: 'should', shuold: 'should', similiar: 'similar', simliar: 'similar', strenght: 'strength',
  supress: 'suppress', suprise: 'surprise', tommorow: 'tomorrow', tomorow: 'tomorrow', truely: 'truly',
  unfortunatly: 'unfortunately', wiht: 'with', wtih: 'with', wihtout: 'without', withotu: 'without',
  woudl: 'would', coudl: 'could', cuold: 'could', abotu: 'about', aobut: 'about', ahve: 'have', hvae: 'have',
  knwo: 'know', konw: 'know', nkow: 'know', wokr: 'work', wrok: 'work', owrk: 'work', peopel: 'people',
  poeple: 'people', problme: 'problem', probelm: 'problem', porblem: 'problem', questoin: 'question',
  rigth: 'right', soem: 'some', somthing: 'something', someting: 'something', somehting: 'something',
  thnak: 'thank', thansk: 'thanks', tehre: 'there', tehy: 'they', htey: 'they', whne: 'when', wehn: 'when',
  wnat: 'want', watn: 'want', agian: 'again', agin: 'again', alwasy: 'always', alwyas: 'always',
  anohter: 'another', beign: 'being', befroe: 'before', comming: 'coming', diffrent: 'different',
  differnt: 'different', "doens't": "doesn't", "dosen't": "doesn't", eveything: 'everything',
  everyting: 'everything', explaination: 'explanation', fianl: 'final', grammer: 'grammar', inital: 'initial',
  intial: 'initial', instaed: 'instead', isntead: 'instead', langauge: 'language', lanugage: 'language',
  mabye: 'maybe', previus: 'previous', writting: 'writing', writen: 'written', accesible: 'accessible',
  accomodate: 'accommodate', alot: 'a lot', aswell: 'as well', everytime: 'every time', atleast: 'at least',
  eachother: 'each other', noone: 'no one', forgoten: 'forgotten', copmlete: 'complete', compelte: 'complete',
  // --- dev vocabulary ---
  fucntion: 'function', funciton: 'function', functino: 'function', fuction: 'function', funtion: 'function',
  retrun: 'return', reutrn: 'return', lenght: 'length', lenth: 'length', widht: 'width', heigth: 'height',
  hieght: 'height', pyhton: 'python', pytohn: 'python', javscript: 'javascript', javasript: 'javascript',
  typscript: 'typescript', tyepscript: 'typescript', typesript: 'typescript', improt: 'import',
  imoprt: 'import', udpate: 'update', upadte: 'update', updtae: 'update', delte: 'delete', deleet: 'delete',
  stirng: 'string', strign: 'string', cosnt: 'const', flase: 'false', ture: 'true', reponse: 'response',
  respone: 'response', resposne: 'response', sucess: 'success', succes: 'success', succesful: 'successful',
  successfull: 'successful', sucessful: 'successful', succesfully: 'successfully', enviroment: 'environment',
  enviornment: 'environment', envrionment: 'environment', dependancy: 'dependency',
  dependancies: 'dependencies', dependecy: 'dependency', paramter: 'parameter', paramters: 'parameters',
  parmeter: 'parameter', paramater: 'parameter', arguement: 'argument', arguements: 'arguments',
  commited: 'committed', commiting: 'committing', comit: 'commit', compnent: 'component',
  componet: 'component', componenet: 'component', databse: 'database', datbase: 'database',
  defualt: 'default', deafult: 'default', directroy: 'directory', direcotry: 'directory', erorr: 'error',
  eror: 'error', errror: 'error', chnage: 'change', cahnge: 'change', chagne: 'change', chnages: 'changes',
  mesage: 'message', messsage: 'message', porject: 'project', projcet: 'project', rpeo: 'repo',
  settigns: 'settings', srever: 'server', servre: 'server', sevrer: 'server', tempalte: 'template',
  templete: 'template', chekc: 'check', cehck: 'check', chcek: 'check', bulid: 'build', biuld: 'build',
  buidl: 'build', exsiting: 'existing', exisiting: 'existing', fiel: 'file', flie: 'file', fodler: 'folder',
  foler: 'folder', ignroe: 'ignore', methdo: 'method', mehtod: 'method', modlue: 'module', moduel: 'module',
  nubmer: 'number', numbre: 'number', obejct: 'object', ojbect: 'object', objetc: 'object', optoin: 'option',
  otuput: 'output', ouptut: 'output', outptu: 'output', pakcage: 'package', packge: 'package',
  pacakge: 'package', passowrd: 'password', pasword: 'password', perfomance: 'performance',
  preformance: 'performance', proccess: 'process', porcess: 'process', progam: 'program', promsie: 'promise',
  propery: 'property', proprety: 'property', pubilc: 'public', qeury: 'query', quiery: 'query',
  recrod: 'record', reigster: 'register', remvoe: 'remove', reomve: 'remove', repalce: 'replace',
  reqeust: 'request', reuqest: 'request', requets: 'request', requried: 'required', reuslt: 'result',
  resutl: 'result', retreive: 'retrieve', retrive: 'retrieve', scirpt: 'script', sciprt: 'script',
  scrpit: 'script', seach: 'search', serach: 'search', sesion: 'session', sesssion: 'session',
  sytem: 'system', sysetm: 'system', systme: 'system', tabel: 'table', talbe: 'table', tyep: 'type',
  tpye: 'type', usre: 'user', uesr: 'user', valeu: 'value', vaule: 'value', varaible: 'variable',
  varialbe: 'variable', variabel: 'variable', varible: 'variable', vairable: 'variable', verison: 'version',
  verion: 'version', veiw: 'view', wrtie: 'write', wirte: 'write', yeild: 'yield', comptuer: 'computer',
  compuetr: 'computer', contorl: 'control', contorller: 'controller', controler: 'controller',
  conifg: 'config', cofnig: 'config', confgi: 'config', configuraiton: 'configuration',
  connetion: 'connection', conection: 'connection', contian: 'contain', contians: 'contains',
  conatiner: 'container', contaienr: 'container', dcoker: 'docker', dokcer: 'docker', gti: 'git',
  brnach: 'branch', branhc: 'branch', puhs: 'push', psuh: 'push', instlal: 'install', isntall: 'install',
  intsall: 'install', depoly: 'deploy', deplyo: 'deploy', clinet: 'client', cleint: 'client',
  asyncronous: 'asynchronous', asynchornous: 'asynchronous', synchornous: 'synchronous',
  authetication: 'authentication', authenticaiton: 'authentication', autentication: 'authentication',
  calback: 'callback', callabck: 'callback', colum: 'column', coloumn: 'column', collumn: 'column',
  comapre: 'compare', constuctor: 'constructor', contructor: 'constructor', depricated: 'deprecated',
  desciption: 'description', descripton: 'description', dictonary: 'dictionary', dicitonary: 'dictionary',
  enpoint: 'endpoint', endpiont: 'endpoint', exectue: 'execute', excecute: 'execute', exeption: 'exception',
  excpetion: 'exception', hanlder: 'handler', handelr: 'handler', implmentation: 'implementation',
  implementaion: 'implementation', implemenation: 'implementation', implment: 'implement',
  impelment: 'implement', interger: 'integer', intger: 'integer', initalize: 'initialize',
  intialize: 'initialize', recusive: 'recursive', recurisve: 'recursive', reslove: 'resolve',
  sepcific: 'specific', specfic: 'specific', specifc: 'specific', statment: 'statement', stroage: 'storage',
  sotrage: 'storage', timout: 'timeout', tiemout: 'timeout', wokring: 'working', workign: 'working',
  tets: 'test', tset: 'test', taks: 'task', pased: 'passed', lauch: 'launch', ouput: 'output',
  lsit: 'list', arary: 'array', arrray: 'array', bolean: 'boolean', boolen: 'boolean',
  ojbects: 'objects', cahce: 'cache', chache: 'cache', reaedme: 'readme', raedme: 'readme',
};

// ---------------------------------------------------------------------------
// Masking: replace regions we must not scan with spaces of equal length so that
// match indices still point into the original text.
// ---------------------------------------------------------------------------

const MASK_RES: RegExp[] = [
  /<!--[\s\S]*?(?:-->|$)/g, // HTML comments
  /(```|~~~)[\s\S]*?(?:\1|$)/g, // fenced blocks
  /`[^`\n]*`?/g, // inline code
  /\b(?:https?|ftp|file|ssh|git):\/\/[^\s<>"')\]]+|\bwww\.[^\s<>"')\]]+/gi, // URLs
  /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, // emails
  /(?:^|(?<=\s))(?:~|\.{1,2})?\/[^\s]*|\b[\w.-]+\/[\w./-]+/g, // paths
];

/** Replace code spans, fenced blocks, URLs, emails and paths with spaces (length-preserving). */
export function maskNonProse(text: string): string {
  let s = text;
  for (const re of MASK_RES) s = s.replace(re, (m) => m.replace(/[^\n]/g, ' '));
  return s;
}

const IDENT_GLUE = /[_\-./\\:@#$]/;

/** Whole-word, case-insensitive lookup against TYPOS. Skips `code` spans, fenced blocks, URLs, paths. */
export function findTypos(text: string): TypoHit[] {
  if (!text) return [];
  const masked = maskNonProse(text);
  const hits: TypoHit[] = [];
  const re = /[A-Za-z0-9_’']+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) !== null) {
    let tok = m[0];
    let start = m.index;
    // trim surrounding apostrophes/quotes
    const lead = tok.match(/^['’]+/);
    if (lead) { start += lead[0].length; tok = tok.slice(lead[0].length); }
    tok = tok.replace(/['’]+$/, '');
    if (tok.length < 2 || /[0-9_]/.test(tok)) continue;
    const end = start + tok.length;
    // skip identifier-ish tokens glued to other word chars: foo.teh, teh-bar, teh.js
    const before = masked[start - 1];
    const before2 = masked[start - 2];
    const after = masked[end];
    const after2 = masked[end + 1];
    if (before && IDENT_GLUE.test(before) && before2 && /\w/.test(before2)) continue;
    if (after && IDENT_GLUE.test(after) && after2 && /\w/.test(after2)) continue;
    if (/[a-z][A-Z]/.test(tok)) continue; // camelCase identifier
    const key = tok.toLowerCase().replace(/’/g, "'");
    const fix = Object.prototype.hasOwnProperty.call(TYPOS, key) ? TYPOS[key] : undefined;
    if (fix) hits.push({ typo: key, fix, index: start });
  }
  return hits;
}

const DOUBLED_OK = new Set([
  'that', 'had', 'very', 'no', 'so', 'bye', 'ha', 'haha', 'really', 'yes', 'ok', 'go', 'well', 'now', 'hey',
  'is', 'do', 'knock', 'more', 'again', 'many', 'far', 'over', 'round', 'ho', 'la', 'na', 'yeah', 'yay',
]);

/** Doubled words like "the the" (excluding legit ones like "that that", "had had"). Returns lowercased words. */
export function findDoubledWords(text: string): string[] {
  if (!text) return [];
  const masked = maskNonProse(text);
  const out: string[] = [];
  const re = /\b([A-Za-z]{2,})\s+\1\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) !== null) {
    const w = m[1].toLowerCase();
    if (!DOUBLED_OK.has(w)) out.push(w);
  }
  return out;
}
