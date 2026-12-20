"""Rebuild the original silent, Korean-captioned game tutorial (Pillow + ffmpeg)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import math, subprocess, random

ROOT = Path(__file__).resolve().parents[2]
W,H,FPS = 960,540,16
FONT=Path('/usr/share/fonts/opentype/noto')
def font(size,bold=False):
    return ImageFont.truetype(str(FONT/('NotoSansCJK-Bold.ttc' if bold else 'NotoSansCJK-Regular.ttc')),size,index=1)
F={s:font(s) for s in (16,18,20,22,24,26,28,30,32,34,36,40)}
B={s:font(s,True) for s in (16,18,20,22,24,26,28,30,32,34,36,40,42,48,52,56,64)}
GOLD='#eac583'; WHITE='#f8efd9'; MUTED='#b5c5bb'; GREEN='#94e1ac'; RED='#f19c95'
SCENES=[
 (7,'게임 준비','4~11명이 모이면 게임을 시작합니다.','마피아 1명과 직업 후보 중 나머지 직업이 무작위로 배정됩니다.'),
 (7,'낮 · 토론','광장에서 대화하며 마피아를 찾아보세요.','생존자마다 토론 시간을 한 번씩 10초 늘리거나 줄일 수 있습니다.'),
 (9,'투표 · 50% 심판','최다 득표자는 심판대에 오릅니다. 동률이면 심판하지 않습니다.','동전 앞면은 생존, 뒷면은 사망. 이장은 한 번 재판정을 시도할 수 있습니다.'),
 (10,'밤 · 능력 사용','먼저 판정 버튼을 눌러 성공해야 대상을 선택할 수 있습니다.','성공률 50%. 실패하면 그날 밤 종료, 해킹당한 다음 밤은 30%.'),
 (7,'아침 · 결과 확인','밤의 행동 결과는 아침에 한꺼번에 공개됩니다.','사망·부활·신문을 확인한 뒤 다시 토론을 시작하세요.'),
 (8,'특수 직업 · 자경단','밤에 살해될 상황에서 게임당 한 번, 기본 50% 확률로 결투합니다.','발사 신호 후 먼저 누르면 공격을 막습니다. 투표 심판은 제외됩니다.'),
 (7,'승리 조건','시민팀은 카운트되는 마피아팀을 모두 제거하면 승리합니다.','마피아팀은 카운트 인원이 나머지 생존자 이상이면 승리합니다.')
]
TOTAL=sum(s[0] for s in SCENES)
def lerp(a,b,t):return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
def roundrect(d,xy,fill,outline=None,r=14,width=1):d.rounded_rectangle(xy,radius=r,fill=fill,outline=outline,width=width)
def text(d,xy,msg,size=26,color=WHITE,bold=False,anchor='lt'):
    d.text(xy,msg,font=(B if bold else F)[size],fill=color,anchor=anchor)
def line(d,pts,c=GOLD,w=3):d.line(pts,fill=c,width=w,joint='curve')
def circle(d,x,y,r,fill,outline=None,width=1):d.ellipse((x-r,y-r,x+r,y+r),fill=fill,outline=outline,width=width)
def arrow(d,x,y,x2,c=GOLD):
    line(d,[(x,y),(x2,y)],c,4);d.polygon([(x2,y),(x2-10,y-7),(x2-10,y+7)],fill=c)
def pill(d,x,y,w,h,msg,fill='#344b41',color=WHITE,fs=20,outline=None):
    roundrect(d,(x,y,x+w,y+h),fill,outline,r=h//2,width=2);text(d,(x+w/2,y+h/2),msg,fs,color,True,'mm')
def panel(d,x,y,w,h,title,accent=GOLD,fill='#20342d'):
    roundrect(d,(x,y,x+w,y+h),fill,'#557064',r=18,width=2)
    text(d,(x+18,y+12),title,22,accent,True)
def pawn(d,x,y,c,selected=False,dead=False,scale=1.0):
    r=16*scale;circle(d,x,y+23*scale,25*scale,'#14221f')
    if dead:
        roundrect(d,(x-15*scale,y-18*scale,x+15*scale,y+20*scale),'#78857f',r=10)
        line(d,[(x-8*scale,y-2*scale),(x+8*scale,y-2*scale)],'#d0d6c7',2);line(d,[(x,y-10*scale),(x,y+9*scale)],'#d0d6c7',2)
    else:
        roundrect(d,(x-17*scale,y-1*scale,x+17*scale,y+23*scale),c,r=8)
        circle(d,x,y-14*scale,r,'#e4c5a1','#f3dfbd',1)
        d.arc((x-14*scale,y-25*scale,x+14*scale,y-5*scale),180,360,fill='#443b32',width=max(1,int(5*scale)))
    if selected:circle(d,x,y-1*scale,31*scale,None,GOLD,3)
def coin(d,x,y,r,t,label,accent=GOLD):
    stretch=max(.12,abs(math.cos(t*math.pi*2))) if t<1 else 1
    rr=r*stretch
    d.ellipse((x-rr,y-r,x+rr,y+r),fill='#775731',outline='#9a713d',width=4)
    d.ellipse((x-rr+3,y-r+4,x+rr-3,y+r-4),fill='#b08845',outline='#fae3a4',width=3)
    if stretch>.64:
        text(d,(x,y-3),label,28,accent,True,'mm')
def role_card(d,x,y,w,h,title,sub,c):
    roundrect(d,(x,y,x+w,y+h),'#1c2c28',c,r=12,width=2)
    circle(d,x+w/2,y+33,14,c)
    text(d,(x+w/2,y+63),title,24,c,True,'mt')
    text(d,(x+w/2,y+h-14),sub,18,MUTED,False,'mb')
def background(i):
    dark=[((20,43,38),(11,24,23)),((43,54,35),(17,31,27)),((54,35,36),(22,22,28)),((24,41,57),(10,25,35)),((37,57,43),(19,34,26)),((45,40,47),(18,23,29)),((25,45,40),(15,24,24))][i]
    im=Image.new('RGB',(W,H));d=ImageDraw.Draw(im)
    for y in range(H):
        d.line((0,y,W,y),fill=lerp(*dark,y/(H-1)))
    # subtle concentric village-square outlines
    for k in (170,245,320):d.ellipse((W/2-k,252-k/3,W/2+k,252+k/3),outline='#405148',width=1)
    return im
BG=[background(i) for i in range(len(SCENES))]
TRIMS=[sum(s[0] for s in SCENES[:i]) for i in range(len(SCENES))]
def frame(i,t):
    duration,title,cap1,cap2=SCENES[i]
    im=BG[i].copy();d=ImageDraw.Draw(im)
    text(d,(36,23),'50% MAFIA',22,GOLD,True)
    text(d,(924,24),f'{i+1} / {len(SCENES)}',18,MUTED,False,'rt')
    text(d,(480,68),title,42,WHITE,True,'mt')
    line(d,[(36,126),(924,126)],'#526b5c',1)
    # In-scene illustrations are examples, not hidden-player data.
    if i==0:
        panel(d,42,145,372,253,'대기실')
        for n,(x,y) in enumerate([(102,223),(182,223),(262,223),(342,223),(102,322),(182,322),(262,322),(342,322)]):
            pawn(d,x,y,['#c59b6c','#648aa1','#8ead7e','#aa78a0','#c59b6c','#648aa1','#8ead7e','#aa78a0'][n]);text(d,(x,y+42),'준비' if n<4 else '참가',18,GREEN if n<4 else MUTED,False,'mt')
        arrow(d,423,272,463)
        panel(d,475,145,443,253,'직업 후보 중 1개 · 무작위 배정')
        role_card(d,495,197,130,176,'경찰','시민',GREEN)
        role_card(d,634,197,130,176,'마피아','마피아팀',RED)
        role_card(d,773,197,125,176,'의사','시민',GREEN)
    elif i==1:
        panel(d,42,145,516,253,'광장 · 낮 토론')
        for n,x in enumerate([114,207,300,393,486]):pawn(d,x,311,['#c59b6c','#648aa1','#8ead7e','#aa78a0','#c59b6c'][n],scale=.95)
        roundrect(d,(74,203,312,247),'#3b594c',r=12);text(d,(193,225),'어제 누구를 의심했어?',20,WHITE,False,'mm')
        if t>1.0:
            roundrect(d,(302,254,534,294),'#374c48',r=12);text(d,(418,273),'조사 결과 있어요.',20,WHITE,False,'mm')
        panel(d,580,145,338,253,'남은 토론 시간')
        sec=48-int(t)+(10 if t>3 else 0)
        text(d,(749,239),'00:'+str(sec).zfill(2),56,GOLD,True,'mm')
        pill(d,603,292,134,57,'−10초','#30463d',WHITE,24)
        pill(d,760,292,134,57,'+10초','#55784c' if t>3 else '#30463d',GREEN if t>3 else WHITE,24)
        text(d,(749,373),'생존자당 1회',20,MUTED,False,'mm')
    elif i==2:
        panel(d,42,145,314,253,'투표 결과')
        for n,(name,count) in enumerate([('루나',3),('별',1),('노을',0)]):
            y=201+n*57
            text(d,(62,y+7),name,22,WHITE,True)
            if count: roundrect(d,(136,y+5,136+count*43,y+32),'#e5bd7b' if n==0 else '#688875',r=4)
            text(d,(330,y+18),f'{count}표',20,GOLD if n==0 else MUTED,True,'rm')
        arrow(d,372,271,436)
        panel(d,449,145,469,253,'루나 · 심판대',GOLD,'#382b2d')
        pawn(d,523,263,'#c59b6c',True,scale=1.25)
        if t<2.5: coin(d,704,266,61,t%1,'50%')
        else:
            coin(d,683,247,48,1,'생존',WHITE);coin(d,819,247,48,1,'사망',WHITE)
            text(d,(683,313),'앞면 50%',20,GREEN,True,'mt');text(d,(819,313),'뒷면 50%',20,RED,True,'mt')
        text(d,(685,374),'동률 → 심판 생략',20,MUTED,False,'mm')
    elif i==3:
        panel(d,42,145,277,253,'1. 능력 판정','#c5d9ee','#1b3343')
        coin(d,180,266,50,t%1 if t<2 else 1,'50%',WHITE)
        pill(d,88,335,184,43,'판정 돌리기','#b88f44','#122020',22)
        arrow(d,329,271,363)
        panel(d,374,145,208,253,'2. 판정 결과','#c5d9ee','#1b3343')
        pill(d,395,210,166,60,'성공','#3c6b50',GREEN,28)
        pill(d,395,293,166,52,'실패','#503d44',RED,26)
        text(d,(478,366),'실패 → 종료',18,MUTED,False,'mm')
        arrow(d,591,271,623)
        panel(d,635,145,283,253,'3. 대상 선택','#c5d9ee','#1b3343')
        for n,x in enumerate([684,775,866]):
            pawn(d,x,266,['#648aa1','#c59b6c','#8ead7e'][n],selected=n==1 and t>4)
            text(d,(x,308),['별','루나','노을'][n],18,WHITE,False,'mt')
        pill(d,691,344,170,36,'능력 사용' if t<6 else '사용 완료','#3c6b50',GREEN,20)
    elif i==4:
        panel(d,42,145,480,253,'밤 결과 · 공개')
        text(d,(63,201),'이번 밤',18,MUTED,False)
        pawn(d,155,284,'#648aa1',dead=t>1.4,scale=1.25)
        pawn(d,286,284,'#c59b6c',dead=t<2.9,scale=1.25)
        text(d,(155,346),'사망',24,RED,True,'mt');text(d,(286,346),'부활',24,GREEN,True,'mt')
        pill(d,369,262,135,48,'신문','#526a49',WHITE,22)
        panel(d,546,145,372,253,'다음 날 · 토론')
        for n,x in enumerate([613,730,847]):pawn(d,x,273,['#c59b6c','#8ead7e','#aa78a0'][n])
        text(d,(732,344),'생존자끼리 의견 공유',22,GREEN,True,'mm')
    elif i==5:
        panel(d,42,145,876,253,'밤 · 비공개 결투 (두 사람만 참여)',GOLD,'#2e2c37')
        role_card(d,65,196,225,176,'자경단','방어',GREEN);role_card(d,670,196,225,176,'공격자','밤의 공격자',RED)
        text(d,(480,218),'VS',36,GOLD,True,'mm')
        if t<3: pill(d,342,278,276,65,'신호 대기…','#544954',WHITE,30)
        elif t<5: pill(d,342,278,276,65,'지금 발사!','#588b55','#f3ffde',30)
        else: pill(d,342,278,276,65,'결투 승리','#526c42',GREEN,30)
        text(d,(480,371),'선입력은 실격',20,MUTED,False,'mm')
    else:
        panel(d,42,145,421,253,'시민팀 승리',GREEN)
        for n,x in enumerate([112,202,292]):
            pawn(d,x,259,'#8ead7e')
        pawn(d,393,259,'#9b635f',dead=True)
        text(d,(252,353),'마피아 카운트 0명',26,GREEN,True,'mm')
        panel(d,485,145,433,253,'마피아팀 승리',RED,'#382b2d')
        pawn(d,559,259,'#9b635f');pawn(d,642,259,'#9b635f')
        text(d,(702,259),'≥',36,GOLD,True,'mm')
        pawn(d,770,259,'#8ead7e');pawn(d,857,259,'#8ead7e')
        text(d,(701,345),'마피아 카운트 ≥ 나머지 생존자',20,RED,True,'mm')
        text(d,(701,377),'생존 마피아 + 접선한 생존 보조',18,MUTED,False,'mm')
    # Legible Korean caption strip; intentionally silent.
    roundrect(d,(26,410,934,508),'#101e1c',r=13,outline='#465c50')
    def caption(y,msg,size,color):
        f=B[size] if color==WHITE else F[size]
        while d.textlength(msg,font=f)>878 and size>18:
            size-=2;f=B[size] if color==WHITE else F[size]
        d.text((480,y),msg,font=f,fill=color,anchor='mm')
    caption(438,cap1,28,WHITE);caption(477,cap2,24,MUTED)
    # chapter timeline with animated progress
    for n,s in enumerate(SCENES):
        x=36+n*128
        roundrect(d,(x,521,x+118,525),'#47574e',r=2)
        progress=1 if n<i else (max(0,min(1,t/duration)) if n==i else 0)
        if progress>0:roundrect(d,(x,521,x+118*progress,525),GOLD,r=2)
    return im

def main():
    poster=frame(0,3);poster.save(ROOT/'public/tutorial-poster.webp','WEBP',quality=82)
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-preset','slow','-crf','28','-pix_fmt','yuv420p','-movflags','+faststart','-threads','3',str(ROOT/'public/tutorial.mp4')]
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    for i,(duration,*_) in enumerate(SCENES):
        for n in range(duration*FPS):
            p.stdin.write(frame(i,n/FPS).tobytes())
    p.stdin.close()
    if p.wait():raise RuntimeError('ffmpeg failed')
    print(ROOT/'public/tutorial.mp4',TOTAL,'seconds')

if __name__=='__main__': main()
