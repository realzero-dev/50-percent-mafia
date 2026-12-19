"""Render original looping scores for 50% Mafia. Requires NumPy and ffmpeg only at build time."""
from pathlib import Path
import numpy as np
import subprocess, tempfile, wave

SR = 32000
OUT = Path(__file__).resolve().parent.parent / "public" / "music"
OUT.mkdir(parents=True, exist_ok=True)
TAU = 2 * np.pi

def freq(n):
    return 440 * 2 ** ((n - 69) / 12)

def env(t, dur, attack, release):
    return np.minimum(t / attack, 1) * np.clip((dur + release - t) / release, 0, 1)

class Score:
    def __init__(self, bpm, bars=8, seed=4):
        self.beat = 60/bpm
        self.length = round(bars*4*self.beat*SR)
        self.mix = np.zeros((self.length, 2), dtype=np.float64)
        self.rng = np.random.default_rng(seed)

    def write(self, at, signal, amp, pan):
        indices = (round(at*self.beat*SR) + np.arange(len(signal))) % self.length
        angle = (pan+1)*np.pi/4
        np.add.at(self.mix[:,0], indices, signal*amp*np.cos(angle))
        np.add.at(self.mix[:,1], indices, signal*amp*np.sin(angle))

    def note(self, at, dur, n, vol=.2, kind="lute", pan=0):
        length=dur*self.beat
        release={"lute":.23,"pizz":.17,"bell":.8,"strings":.35,"cello":.28,"flute":.16,"mallet":.3}[kind]
        t=np.arange(round((length+release)*SR))/SR
        f=freq(n)
        phase=TAU*f*t
        if kind=="lute":
            # Plucked string: brighter partials disappear rapidly into the warm fundamental.
            wave_=sum((1/k**1.2)*np.sin(k*phase+.08*k)*np.exp(-t*(1.9+.83*k)) for k in range(1,8))
            wave_+=.045*self.rng.normal(size=len(t))*np.exp(-t*95)
            wave_*=env(t,length,.008,release)
        elif kind=="pizz":
            wave_=(np.sin(phase)+.48*np.sin(phase*2)*np.exp(-t*7)+.16*np.sin(phase*3)*np.exp(-t*12))*np.exp(-t*4.5)
            wave_*=env(t,length,.012,release)
        elif kind=="bell":
            wave_=sum(a*np.sin(phase*k)*np.exp(-t*d) for k,a,d in [(1,1,2.5),(2.01,.25,4),(3.99,.15,6),(5.43,.12,9)])
            wave_*=env(t,length,.009,release)
        elif kind=="mallet":
            wave_=(np.sin(phase)*np.exp(-t*5)+.19*np.sin(phase*3.97)*np.exp(-t*13)+.07*np.sin(phase*7.4)*np.exp(-t*23))*env(t,length,.005,release)
        elif kind in ("strings","cello"):
            vib=.15*np.sin(TAU*4.8*t); x=phase+vib
            wave_=(np.sin(x)+.36*np.sin(2*x+.2)+.18*np.sin(3*x)+.08*np.sin(4*x))*0.65
            wave_+=.24*np.sin(phase*1.003-.7)+.10*np.sin(phase*.996*2)
            wave_*=env(t,length,.12 if kind=="cello" else .21,release)
            wave_*=1+.035*np.sin(TAU*2.3*t)
        else: # airy wooden flute
            x=phase+.19*np.sin(TAU*5.1*t)
            wave_=(np.sin(x)+.13*np.sin(2*x)+.045*np.sin(3*x)+.025*self.rng.normal(size=len(t)))*env(t,length,.055,release)
        self.write(at,wave_,vol,pan)

    def drum(self, at, kind, vol, pan=0):
        duration={"kick":.42,"wood":.115,"tick":.07,"frame":.23,"boom":.62}[kind]
        t=np.arange(round(duration*SR))/SR
        noise=self.rng.normal(size=len(t))
        if kind in ("kick","boom"):
            start,end=(110,54) if kind=="kick" else (83,37)
            phase=TAU*(end*t+(start-end)*.038*(1-np.exp(-t/.038)))
            y=(np.sin(phase)+.07*noise*np.exp(-t*60))*np.exp(-t*(12 if kind=="kick" else 7))
        elif kind=="wood":
            y=(np.sin(TAU*726*t)+.3*np.sin(TAU*1243*t)+.20*noise)*np.exp(-t*60)
        elif kind=="tick":
            y=(noise-np.r_[0,noise[:-1]])*.35*np.exp(-t*95)
        else:
            y=(.6*np.sin(TAU*188*t)+.24*np.sin(TAU*293*t)+.25*noise)*np.exp(-t*21)
        y*=np.minimum(1,t/.003)
        self.write(at,y,vol,pan)

    def export(self, filename):
        # Circular reflections preserve reverb through the loop seam. Mild stereo ambience.
        dry=self.mix.copy()
        for delay,amount in ((.061,.095),(.103,.072),(.177,.043),(.291,.026)):
            self.mix+=np.roll(dry[:,::-1],int(delay*SR),axis=0)*amount
        self.mix-=self.mix.mean(axis=0)
        rms=np.sqrt(np.mean(self.mix**2))
        self.mix*=.12/max(rms,1e-9)
        self.mix=np.tanh(self.mix*1.12)/1.12
        peak=np.abs(self.mix).max()
        if peak>.78:self.mix*=.78/peak
        samples=(self.mix*32767).astype("<i2")
        with tempfile.TemporaryDirectory() as d:
            wav=Path(d)/"score.wav"
            with wave.open(str(wav),"wb") as w:
                w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(samples.tobytes())
            # LAME metadata preserves original length for gapless browser decoding.
            subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-i",str(wav),
                            "-codec:a","libmp3lame","-b:a","48k","-map_metadata","-1",
                            str(OUT/filename)],check=True)
        print(filename,round(self.length/SR,2),"s",round(20*np.log10(np.sqrt(np.mean(self.mix**2))),1),"dB RMS")

# Day — an original folk/chamber theme in D major, with a gentle lute ostinato,
# alternating phrases and a warm countermelody. The same four-note motif returns throughout.
def day():
    s=Score(92,12,42)
    chords=[
      (50,[62,66,69,74]),(47,[59,62,66,69]),(43,[59,62,67,71]),(45,[61,64,69,73]),
      (50,[62,66,69,74]),(42,[57,62,66,69]),(43,[59,62,67,71]),(45,[61,64,69,73]),
      (47,[59,62,66,69]),(43,[59,62,67,71]),(40,[59,64,67,71]),(45,[61,64,69,73])]
    melody=[
      [(0,1,66),(1,.5,69),(1.5,.5,71),(2,1.5,74),(3.5,.5,73)],
      [(0,1,71),(1,1,69),(2,1.5,66)],
      [(0,1,67),(1,.5,69),(1.5,.5,71),(2,1,74),(3,1,71)],
      [(0,1,69),(1,.5,71),(1.5,.5,69),(2,1.5,64)],
      [(0,1,66),(1,.5,69),(1.5,.5,71),(2,1.5,74)],
      [(0,1,76),(1,.5,74),(1.5,.5,73),(2,1.5,69)],
      [(0,1,71),(1,.5,69),(1.5,.5,67),(2,1.5,66)],
      [(0,1,64),(1,1,66),(2,1.5,69)],
      [(0,1,74),(1,.5,73),(1.5,.5,71),(2,1.5,69)],
      [(0,1,67),(1,.5,69),(1.5,.5,71),(2,1.5,74)],
      [(0,1,76),(1,1,74),(2,1,71),(3,1,67)],
      [(0,1,69),(1,.5,71),(1.5,.5,73),(2,1.4,74)]]
    for i,(bass,c) in enumerate(chords):
        b=4*i
        s.note(b,1.8,bass,.16,"pizz",-.16);s.note(b+2,1.7,bass+7,.12,"pizz",-.16)
        for j,k in enumerate([0,1,2,1,3,2,1,2]):
            s.note(b+j*.5,.40,c[k],.11 if j%2==0 else .074,"lute",-.46)
        for j,n in enumerate(c[:3]):s.note(b,3.72,n,.023,"strings",.35-j*.15)
        for at,d,n in melody[i]:
            s.note(b+at,d,n,.12,"flute",.27)
            if i%4 in (2,3):s.note(b+at,d*.72,n-12,.036,"mallet",.57)
        s.drum(b+1,"frame",.035,-.3);s.drum(b+3,"wood",.03,.35)
        for x in (.5,1.5,2.5,3.5):s.drum(b+x,"tick",.016,.52)
    s.export("day.mp3")

# Night — D minor, sparse low strings, bell fragments, soft heartbeat and slow harmonic turns.
def night():
    s=Score(68,8,73)
    chords=[(38,[50,57,65]),(34,[53,58,62]),(31,[55,58,62]),(33,[52,55,61]),
            (38,[50,57,64]),(34,[53,58,65]),(31,[55,58,62]),(33,[52,55,61])]
    for i,(bass,c) in enumerate(chords):
        b=4*i
        s.note(b,3.7,bass,.18,"cello",-.15)
        for j,n in enumerate(c):s.note(b,3.8,n,.047,"strings",[-.42,.28,.55][j])
        for j,n in enumerate((c[0],c[1],c[2],c[1])):s.note(b+j,.7,n,.07,"pizz",-.37)
        if i%2==0:
            for at,d,n in ((.5,.7,65),(1.75,.64,69),(2.75,.8,70)):s.note(b+at,d,n,.090,"bell",.40)
        else:
            for at,n in ((1,69),(2.5,65),(3.25,64 if i in (3,7) else 62)):
                s.note(b+at,.55,n,.075,"bell",.35)
        for beat in (0,2):
            s.drum(b+beat,"kick",.15);s.drum(b+beat+.23,"kick",.065)
        s.drum(b+3.5,"tick",.019,.4)
    s.export("night.mp3")

# Vote — increasingly busy pizzicato with a ticking clock and syncopated frame drum.
def vote():
    s=Score(116,8,91)
    chords=[(38,[50,53,57,62]),(41,[53,57,60,65]),(43,[55,58,62,67]),(33,[49,52,55,57]),
            (38,[50,53,57,62]),(46,[50,53,58,62]),(43,[55,58,62,67]),(33,[49,52,55,57])]
    for i,(bass,c) in enumerate(chords):
        b=4*i
        for beat in (0,1.5,2,3.5):s.note(b+beat,.46,bass+(7 if beat==3.5 else 0),.17,"pizz",-.20)
        for j,k in enumerate([0,2,1,2,0,3,2,1]):
            s.note(b+j*.5,.34,c[k],.095 if j%2==0 else .060,"pizz",-.49)
        for j,beat in enumerate((0,.75,1.5,2.5,3.25)):
            if i%2==0: n=[65,69,70,69,65][j]
            else:n=[64,65,69,67,64][j]
            s.note(b+beat,.26,n,.062,"mallet",.44)
        for beat in (0,2):s.drum(b+beat,"kick",.12)
        for beat in (1,3):s.drum(b+beat,"frame",.09,-.18)
        for j in range(8):s.drum(b+j*.5,"wood" if j%2==0 else "tick",.036 if j%2==0 else .022,.52 if j%2==0 else -.5)
    s.export("vote.mp3")

# Judgment — slow suspenseful pedal and dramatic low impacts, with a small bell motif
# that leaves space for the actual coin-toss sound effect.
def judgment():
    s=Score(80,8,117)
    chords=[(38,[50,53,57]),(38,[50,55,58]),(34,[46,53,57]),(33,[45,52,55]),
            (38,[50,53,57]),(39,[51,55,58]),(34,[46,53,58]),(33,[45,52,61])]
    for i,(bass,c) in enumerate(chords):
        b=4*i
        s.note(b,3.8,bass,.20,"cello",-.26)
        for j,n in enumerate(c):s.note(b,3.5,n,.058,"strings",[-.46,.1,.5][j])
        for a in (0,1,2,3):
            s.note(b+a,.48,c[a%3],.075,"pizz",.26)
            s.drum(b+a+.48,"wood",.032,.5)
        for a,n in ((.5,65),(1.5,69),(2.5,70 if i%2==0 else 67)):
            s.note(b+a,.52,n,.068,"bell",.43)
        s.drum(b,"boom",.20)
        s.drum(b+2.5,"kick",.10)
        if i in (3,7):
            for j in range(4):s.drum(b+3+j*.25,"frame",.045+j*.012,-.25+j*.15)
    s.export("judgment.mp3")

if __name__=="__main__":
    day();night();vote();judgment()
