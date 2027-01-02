# 重新生成 public/fonts 里的字体文件。平时不用跑，换字体或补字时才用。
# 需要：pip install fonttools；Google Fonts 的 NotoSansSC、NotoSerifSC 可变字体放到 tmp/fonts；npm i togscc 装到 tmp/fonts/npm（通用规范汉字表）。
# 常用字（覆盖公开岗位文字的 99.99%，外加常见人名用字）放进 -a，其余放进 -b，用到才下载。跑完记得更新 scripts/fonts.json。
import json,subprocess,glob,gzip,os
from collections import Counter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
R='.'
subprocess.run(['git','fetch','-q','--depth=1','origin','data'],cwd=R)
txt=subprocess.run('git archive FETCH_HEAD | tar -xO',shell=True,cwd=R,capture_output=True).stdout.decode('utf8','ignore')
cnt=Counter(txt)
t=''
for f in glob.glob('tmp/fonts/npm/node_modules/togscc/**/*',recursive=True):
    if os.path.isfile(f) and f.endswith(('.json','.js','.txt')): t+=open(f,encoding='utf8',errors='ignore').read()
H=lambda c:'\u4e00'<=c<='\u9fff' or '\u3400'<=c<='\u4dbf' or ord(c)>0x20000
han={c for c in t if H(c)};gb=set();l1=set()
for a in range(0xa1,0xf8):
    for b in range(0xa1,0xff):
        try:
            c=bytes([a,b]).decode('gb2312');gb.add(c)
            if 0xb0<=a<=0xd7:l1.add(c)
        except: pass
names=set('婷睿琪瑜玥琳璐瑶玮珺琦璇瑾琛璟瑄煜烨焱熠炜炫彤昊昱晗晖暄旻晟曦皓颢淇沐泓泽润涵澜漪潇滢瀚灏宸宥宇宁寰峻岚嵘崴屹嵩妍娜娅婕婧媛嫣姝婉嬿妤芮苒茜荃莹莉蓉蕾薇芷芸苑萱葳蕙馨歆忻怡恺恬惟悦愉懿钰铭铮锐镕锴鑫铄钧钊靖霖霏雯霆骁骏骐骞鹏鸿鸢麒麟龄倩俪偲佑佳俊倬伊仪妮娟嫦梓柠栩桐楷楠榕槿樱朔朗琨琮瑛瑞璋璞瓒珂珈珊珞琬琰赟斌彬郝郜郦邵邓郗阮隗靳韦祁芮荀茹褚裴覃')
ex={chr(i) for i in range(32,127)}|{chr(i) for i in range(0xa0,0x180)}|set('•·●■▪◦–—‘’“”…‰′″※→←↑↓✓★☆℃℉Ωμ±×÷≤≥≈≠∞²³¹₀₁₂₃₄₅₆₇₈₉⁰⁴⁵⁶⁷⁸⁹①②③④⑤⑥⑦⑧⑨⑩€£¥™®©・｜')
sym={c for c in gb if not H(c)}|ex
freq={c for c,n in cnt.items() if n>=12 and H(c)}
A=(freq|names|{c for c in l1 if cnt[c]>=2})&(han|gb)|sym
B=(han|gb)-A
cov=sum(n for c,n in cnt.items() if c in A)/sum(n for c,n in cnt.items() if c in A|B)
print('A',len(A),'B',len(B),'覆盖',cov)
out=R+'/public/fonts'
for f in glob.glob(out+'/*.bin'): os.remove(f)
for src,tag,w in [('NotoSansSC','sans',400),('NotoSansSC','sans',700),('NotoSerifSC','serif',400),('NotoSerifSC','serif',700)]:
    for part,ch in (('a',A),('b',B)):
        f=instantiateVariableFont(TTFont('tmp/fonts/'+src),{'wght':w})
        o=subset.Options();o.layout_features=[];o.hinting=False;o.glyph_names=False;o.notdef_outline=True;o.name_IDs=[0,13,14];o.drop_tables+=['GSUB','GPOS','GDEF','BASE','vhea','vmtx','VORG','STAT','DSIG','gasp','OS/2','post','MVAR','HVAR','avar']
        s=subset.Subsetter(o);s.populate(unicodes=[ord(c) for c in ch]);s.subset(f)
        p=f'tmp/fonts/{tag}-{w}-{part}.ttf';f.save(p);z=gzip.compress(open(p,'rb').read(),9,mtime=0);open(f'{out}/{tag}-{w}-{part}.bin','wb').write(z);print(tag,w,part,len(z)//1024,'KB')
