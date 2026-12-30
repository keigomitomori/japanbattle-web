// check-yomi.mjs から使う。1行「目印<タブ>{漢字|かんじ} 入りの文」を読み、Mac の日本語辞書の読みとちがう語を出す
import Foundation
// 1行: 目印 \t {漢字|かんじ} 入りの文。文全体を辞書で読み、ふりがなと合わない所を出す
func hira(_ s:String)->String{let m=NSMutableString(string:s);CFStringTransform(m,nil,kCFStringTransformLatinHiragana,false);CFStringTransform(m,nil,"Katakana-Hiragana" as CFString,false);return m as String}
let L=try! String(contentsOfFile:CommandLine.arguments[1],encoding:.utf8).split(separator:"\n")
for l in L{let p=l.split(separator:"\t",maxSplits:1).map(String.init);if p.count<2{continue}
 var plain="",marks:[(Int,Int,String)]=[];var i=p[1].startIndex
 while i<p[1].endIndex{if p[1][i]=="{",let e=p[1][i...].firstIndex(of:"}"),let b=p[1][i..<e].firstIndex(of:"|"){let k=String(p[1][p[1].index(after:i)..<b]),r=String(p[1][p[1].index(after:b)..<e]);let s=(plain as NSString).length;plain+=k;marks.append((s,(plain as NSString).length,r));i=p[1].index(after:e)}else{plain.append(p[1][i]);i=p[1].index(after:i)}}
 let ns=plain as NSString,t=CFStringTokenizerCreate(nil,plain as CFString,CFRangeMake(0,ns.length),kCFStringTokenizerUnitWordBoundary,Locale(identifier:"ja_JP") as CFLocale)
 var toks:[(Int,Int,String)]=[];var ty=CFStringTokenizerAdvanceToNextToken(t);while !ty.isEmpty{let r=CFStringTokenizerGetCurrentTokenRange(t);let w=ns.substring(with:NSMakeRange(r.location,r.length));let la=(CFStringTokenizerCopyCurrentTokenAttribute(t,kCFStringTokenizerAttributeLatinTranscription) as? String).map(hira) ?? w;toks.append((r.location,r.location+r.length,la));ty=CFStringTokenizerAdvanceToNextToken(t)}
 func nz(_ s:String)->String{var x=s;for(p,q)in[("ー",""),("づ","ず"),("ぢ","じ"),("おお","おう"),("を","お"),("'","")]{x=x.replacingOccurrences(of:p,with:q)};return x}
 var n=0;while n<toks.count{let a=toks[n].0;var b=toks[n].1,h=toks[n].2;n+=1
  while marks.contains(where:{$0.0<b&&b<$0.1})&&n<toks.count{b=toks[n].1;h+=toks[n].2;n+=1}
  let w=ns.substring(with:NSMakeRange(a,b-a));if !w.unicodeScalars.contains(where:{$0.value>=0x4E00&&$0.value<=0x9FFF||$0.value==0x3005}){continue}
  var mine="",c=a;while c<b{if let m=marks.first(where:{$0.0==c}){mine+=m.2;c=m.1}else{mine+=ns.substring(with:NSMakeRange(c,1));c+=1}}
  if nz(hira(h)) != nz(hira(mine)){let s=max(0,a-6),e=min(ns.length,b+6);print([w,mine,h,p[0],ns.substring(with:NSMakeRange(s,e-s))].joined(separator:"\t"))}}}
