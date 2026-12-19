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
        release={"lute":.23,"pizz":.17,"bell":.8,"strings":.35,"cello":.28,"flute":.16,"mallet":.3,"bow":.27,"brass":.25,"bass":.16,"stacc":.14,"scrape":.45,"felt":.31}[kind]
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
        elif kind in ("bow","stacc"):
            # Layered detuned bowed harmonics, audible in the midrange on small phone speakers.
            wobble=.21*np.sin(TAU*5.0*t)+.06*np.sin(TAU*2.7*t)
            wave_=np.zeros_like(t)
            for det,amp,shift in [(.996,.26,.8),(1,.6,0),(1.004,.25,-.7)]:
                q=phase*det+wobble+shift
                wave_+=amp*sum(np.sin(k*q+.11*k)*(.78/k**1.25)*np.exp(-.046*k) for k in range(1,9))
            bow_noise=self.rng.normal(size=len(t))
            bow_noise=np.convolve(bow_noise,np.ones(7)/7,mode="same")
            wave_+=.025*bow_noise
            wave_*=env(t,length,.16 if kind=="bow" else .025,release)
            if kind=="stacc":wave_*=np.exp(-t*2.2)
            else:wave_*=.82+.18*np.sin(TAU*.57*t-1)
        elif kind=="brass":
            q=phase+.09*np.sin(TAU*4.4*t)
            # Restrained low brass, with attack growing darker partials rather than a bright fanfare.
            rise=np.minimum(1,t/.18)
            wave_=np.sin(q)+sum((.52/k**.8)*np.sin(q*k-.3*k)*rise for k in range(2,10))
            wave_+=.30*np.sin(phase*.997)+.16*np.sin(phase*1.006*2)
            wave_*=env(t,length,.10,release)*(.8+.2*np.exp(-t*.9))
        elif kind=="bass":
            wave_=(np.sin(phase)+.52*np.sin(2*phase+.21)+.20*np.sin(3*phase))*env(t,length,.025,release)
            wave_*=.80+.20*np.exp(-t*3)
        elif kind=="scrape":
            # Slow dissonant swell, with shifting bow pressure and a breath of filtered noise.
            q=phase+.31*np.sin(TAU*4.8*t)
            wave_=.8*np.sin(q)+.43*np.sin(phase*1.012+.4)+.18*np.sin(2*q)+.085*np.sin(3*q)
            grain=np.convolve(self.rng.normal(size=len(t)),np.ones(17)/17,mode="same")
            wave_=(wave_+.23*grain)*env(t,length,max(.20,length*.42),release)
        elif kind=="felt":
            wave_=(np.sin(phase)+.47*np.sin(phase*2)*np.exp(-t*4)+.17*np.sin(phase*3)*np.exp(-t*8)+.06*np.sin(phase*4.03)*np.exp(-t*14))*np.exp(-t*2.1)
            wave_*=env(t,length,.012,release)
        else: # airy wooden flute
            x=phase+.19*np.sin(TAU*5.1*t)
            wave_=(np.sin(x)+.13*np.sin(2*x)+.045*np.sin(3*x)+.025*self.rng.normal(size=len(t)))*env(t,length,.055,release)
        self.write(at,wave_,vol,pan)

    def drum(self, at, kind, vol, pan=0):
        duration={"kick":.42,"wood":.115,"tick":.07,"frame":.23,"boom":.62,"taiko":.68,"snare":.22,"rattle":.36,"metal":.55}[kind]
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
        elif kind=="taiko":
            phase=TAU*(72*t+96*.045*(1-np.exp(-t/.045)))
            y=(.62*np.sin(phase)+.28*np.sin(phase*1.55)*np.exp(-t*9)+.13*np.sin(phase*2.14)*np.exp(-t*16)+.17*noise*np.exp(-t*48))*np.exp(-t*7.8)
        elif kind=="snare":
            grain=np.convolve(noise,np.ones(4)/4,mode="same")
            y=(.47*noise+.32*grain+.24*np.sin(TAU*183*t)*np.exp(-t*28))*np.exp(-t*19)
        elif kind=="rattle":
            y=(noise-np.r_[0,noise[:-1]])*.36*np.exp(-t*12)*(.65+.35*np.cos(TAU*42*t))
        elif kind=="metal":
            y=sum(a*np.sin(TAU*f*t)*np.exp(-t*d) for a,f,d in [(.4,288,8),(.27,633,11),(.16,979,16),(.08,1471,20)])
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

# Original suspense score. A D/E-flat/A-flat/A cell links all four stages.
# It never resolves into a cheerful major cadence. Each phase has its own pacing.
def day():
    # Interrogation, not a peaceful town: sparse felt piano, bass and an uneasy drone.
    s=Score(84,12,421)
    harmony=[
      (38,[50,53,57,63]),(38,[50,53,56,63]),(39,[51,55,58,62]),(33,[49,52,55,63]),
      (38,[50,53,57,63]),(38,[50,54,56,63]),(34,[50,53,58,61]),(33,[49,52,55,63]),
      (38,[50,53,56,63]),(39,[51,55,57,62]),(35,[47,53,56,62]),(33,[49,52,55,63])]
    fragments=[
      [(0,1.5,62),(2.5,.55,63),(3.25,.52,56)],
      [(1,1.15,57),(3,.6,53)],
      [(0.5,1.1,58),(2.25,.65,57),(3.1,.6,51)],
      [(1,1.6,49),(3,.7,51)],
      [(0,1.35,62),(1.75,.6,63),(3,.65,57)],
      [(1,.9,56),(2.75,.9,53)],
      [(0,1.2,58),(2.5,.7,57)],
      [(0.75,1.25,55),(3,.65,49)],
      [(0,1.1,62),(1.6,.5,63),(3.1,.65,56)],
      [(1,1.4,55),(3,.6,51)],
      [(0,1.4,59),(2.5,.8,53)],
      [(1,.9,49),(3,.7,51)]]
    for i,(bass,chord) in enumerate(harmony):
        b=i*4
        s.note(b,3.6,bass,.18,"cello",-.18)
        s.note(b,3.75,chord[0],.065,"bow",-.43)
        s.note(b+.15,3.55,chord[2],.049,"bow",.42)
        s.note(b+1,2.8,chord[3],.038,"scrape",.47)
        for a,d,n in fragments[i]:s.note(b+a,d,n,.115,"felt",.19)
        for a,n in ((.75,chord[1]),(2,chord[0]),(3.5,chord[2])):
            s.note(b+a,.28,n,.075,"stacc",-.45)
        s.drum(b,"kick",.15);s.drum(b+2.65,"taiko",.065)
        for a in (.5,1.5,2.5,3.5):s.drum(b+a,"wood",.027,.52)
        if i in (3,7,11):s.drum(b+3.5,"metal",.054,-.35)
    s.export("day.mp3")

def night():
    # Dark, stalking night: semitone clusters, dissonant drones, heartbeat and faint iron.
    s=Score(70,8,773)
    chords=[(38,[50,51,56]),(38,[50,53,56]),(39,[51,55,57]),(33,[49,51,55]),
            (38,[50,51,56]),(36,[48,49,54]),(39,[51,55,57]),(33,[49,51,56])]
    for i,(bass,c) in enumerate(chords):
        b=i*4
        s.note(b,3.78,bass-12,.13,"bass",0)
        s.note(b,3.75,bass,.21,"cello",-.25)
        s.note(b,3.72,c[0],.075,"bow",-.48)
        s.note(b+.18,3.55,c[1],.063,"scrape",.50)
        s.note(b+.72,2.88,c[2],.085,"scrape",.22)
        for a,n in ((.65,c[0]),(2.35,c[2]),(3.25,c[1])):
            s.note(b+a,.33,n,.05,"stacc",-.32)
        # An irregular threatening double impact; no bright melodic arpeggio.
        for beat in (0,2.1):
            s.drum(b+beat,"taiko",.21);s.drum(b+beat+.23,"kick",.11)
        s.drum(b+1.38,"metal",.048,.59);s.drum(b+3.6,"rattle",.035,-.45)
        if i%2==1:
            s.note(b+2.8,1.05,c[1]+12,.045,"scrape",-.65)
    s.export("night.mp3")

def vote():
    # A suffocating, ominous interrogation cue. No bright clock ticks, cheerful
    # syncopation or upper melody: persistent D/E-flat semitone and tritone tension.
    # The pulse stays driven without becoming a jaunty dance rhythm.
    s=Score(96,8,9316)
    progression=[
      (38,50,51,56),(38,50,51,54),(39,51,52,57),(38,50,51,56),
      (38,50,53,56),(37,49,50,55),(39,51,52,57),(38,50,51,56)]
    for i,(root,low,cluster,tritone) in enumerate(progression):
        b=4*i
        # Floor-level rumbling pedal, bowed unison and a close-pitched uneasy cluster.
        s.note(b,3.84,root-12,.12,"bass",0)
        s.note(b,3.82,root,.18,"cello",-.20)
        s.note(b,3.76,low,.092,"bow",-.49)
        s.note(b+.10,3.60,cluster,.072,"scrape",.42)
        s.note(b+.35,3.45,tritone,.067,"scrape",.16)
        # Deliberately low repeated warning figure instead of a rising tune.
        for j,a in enumerate((0,1,2,2.5,3)):
            n=root if j!=3 else root+1
            s.note(b+a,.40,n,.125 if j in (0,2) else .091,"stacc",-.37)
        if i in (1,3,5,7):
            s.note(b+2.0,1.72,tritone-12,.105,"brass",.33)
            s.note(b+2.15,1.65,cluster-12,.085,"scrape",-.48)
        else:
            s.note(b+.1,1.75,root,.105,"brass",.32)
        # Dark and massive drums; an accelerating double impact at the end of every phrase.
        for a,v in ((0,.24),(1.0,.085),(2,.19),(3,.12),(3.5,.08)):
            s.drum(b+a,"taiko",v,-.08)
        s.drum(b,"boom",.16)
        s.drum(b+2.0,"kick",.12)
        # Soft iron strike and dull skin instead of bright mechanical clicks.
        s.drum(b+1.65,"metal",.028,-.60)
        s.drum(b+2.65,"frame",.055,.35)
        if i in (3,7):
            for j in range(4):s.drum(b+3+j*.25,"taiko",.055+j*.025,-.15+j*.1)
            s.note(b+2.7,1.20,tritone,.067,"scrape",.53)
    s.export("vote.mp3")

def judgment():
    # The most oppressive cue: ominous low brass, tension swell and heavy ceremonial drums.
    s=Score(88,8,1171)
    chords=[(38,[50,51,56,57]),(38,[50,53,56,63]),(39,[51,55,57,62]),(33,[49,51,55,61]),
            (38,[50,51,56,57]),(39,[51,54,57,62]),(34,[50,53,56,58]),(33,[49,51,55,63])]
    for i,(bass,c) in enumerate(chords):
        b=i*4
        s.note(b,3.7,bass-12,.125,"bass")
        s.note(b,3.7,bass,.155,"brass",-.16)
        s.note(b,3.6,c[0],.078,"bow",-.45)
        s.note(b+.35,3.4,c[1],.062,"scrape",.48)
        s.note(b+.8,2.8,c[2],.085,"scrape",.26)
        for a,n in ((.05,c[0]),(1.55,c[2]),(2.8,c[1])):
            s.note(b+a,.34,n,.12,"brass",.40)
        for a in (0,1.5,2.5):s.drum(b+a,"taiko",.25 if a==0 else .15)
        for a in (.75,1.75,2.75,3.25):s.drum(b+a,"wood",.033,.50)
        s.drum(b+2,"metal",.055,-.42)
        if i in (3,7):
            s.note(b+2.5,1.4,c[3],.045,"scrape",.3)
            for j in range(6):s.drum(b+2.5+j*.25,"snare",.045+j*.016,-.28+j*.1)
    s.export("judgment.mp3")

if __name__=="__main__":
    day();night();vote();judgment()
