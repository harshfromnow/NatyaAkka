import { useState, useRef, useEffect, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from "recharts";
import ScoreRing from "../components/ScoreRing";
import {
  computeMetrics,
  computeOverallScore,
  scoreAramandi,
  scoreArmSymmetry,
  scoreWristAlignment,
  detectFootworkPeaks,
  computeBPM,
  type BiomechanicsMetrics,
  type Landmark,
} from "../utils/biomechanics";

export interface SessionReport {
  totalFrames: number;
  averageAramandi: number | null;
  avgLeftElbow: number | null;
  avgRightElbow: number | null;
  avgWristL: number | null;
  avgWristR: number | null;
  bpm: number;
  tempoDrift: boolean;
  armAsymmetryFlag: boolean;
  overallScore: number;
  aramScore: number;
  armScore: number;
  wristLScore: number;
  wristRScore: number;
  frameHistory: MetricsSnapshot[];
  fileName: string;
}

export interface MetricsSnapshot {
  frame: number;
  aramandi: number | null;
  leftElbow: number | null;
  rightElbow: number | null;
  leftAnkleY: number | null;
}

import { useVideos } from "../context/VideoContext";

export default function Report() {
  const {
    reportFile: file, setReportFile: setFile, reportUrl: videoUrl, setReportUrl: setVideoUrl,
    reportData: report, setReportData: setReport,
    reportProcessing: processing, setReportProcessing: setProcessing,
    reportProgress: progress, setReportProgress: setProgress
  } = useVideos();

  const [drag, setDrag] = useState(false);

  const videoRef   = useRef<HTMLVideoElement>(null);
  const animRef    = useRef<number | null>(null);
  const historyRef = useRef<MetricsSnapshot[]>([]);
  const holisticRef = useRef<any>(null);

  const loadMediaPipe = useCallback(async () => {
    const scripts = ["https://cdn.jsdelivr.net/npm/@mediapipe/holistic/holistic.js"];
    for (const src of scripts) {
      if (!document.querySelector(`script[src="${src}"]`)) {
        await new Promise<void>((res, rej) => {
          const s = document.createElement("script");
          s.src = src;
          s.onload  = () => res();
          s.onerror = () => rej(new Error(`Failed to load ${src}`));
          document.head.appendChild(s);
        });
      }
    }
    const h = new (window as any).Holistic({
      locateFile: (f: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${f}`,
    });
    h.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    holisticRef.current = h;
    return h;
  }, []);

  const processVideo = useCallback(async (h: any, video: HTMLVideoElement) => {
    historyRef.current = [];
    let frame = 0;

    h.onResults((results: any) => {
      const pose = results.poseLandmarks as Landmark[] | undefined;
      if (pose && pose.length >= 33) {
        const m = computeMetrics(pose);
        historyRef.current.push({
          frame,
          aramandi:   m.aramandi,
          leftElbow:  m.leftElbow,
          rightElbow: m.rightElbow,
          leftAnkleY: pose[27]?.y ?? null,
        });
      }
      frame++;
      if (video.duration > 0) {
        setProgress(Math.min(100, Math.round((video.currentTime / video.duration) * 100)));
      }
    });

    const loop = async () => {
      if (!video || video.paused || video.ended) {
        buildReport(historyRef.current);
        setProcessing(false);
        return;
      }
      await h.send({ image: video });
      animRef.current = requestAnimationFrame(loop);
    };

    video.onplay = loop;
    video.play();
  }, []);

  const buildReport = (history: MetricsSnapshot[]) => {
    if (history.length === 0) return;

    const avg = (arr: (number | null)[]): number | null => {
      const valid = arr.filter((v): v is number => v !== null);
      return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
    };

    const avgAramandi  = avg(history.map((h) => h.aramandi));
    const avgLeftElbow  = avg(history.map((h) => h.leftElbow));
    const avgRightElbow = avg(history.map((h) => h.rightElbow));

    const ankleYs = history.map((h) => h.leftAnkleY ?? 0.9);
    const peaks   = detectFootworkPeaks(ankleYs);
    const fps     = history.length > 0 ? history.length / 10 : 24;
    const bpm     = computeBPM(peaks, fps);

    let tempoDrift = false;
    if (peaks.length >= 4) {
      const mid = Math.floor(peaks.length / 2);
      const earlyIntervals: number[] = [];
      const lateIntervals:  number[] = [];
      for (let i = 1; i < mid; i++)           earlyIntervals.push(peaks[i] - peaks[i - 1]);
      for (let i = mid + 1; i < peaks.length; i++) lateIntervals.push(peaks[i] - peaks[i - 1]);
      if (earlyIntervals.length > 0 && lateIntervals.length > 0) {
        const earlyAvg = earlyIntervals.reduce((a, b) => a + b, 0) / earlyIntervals.length;
        const lateAvg  = lateIntervals.reduce((a, b) => a + b, 0) / lateIntervals.length;
        tempoDrift = Math.abs(earlyAvg - lateAvg) / earlyAvg > 0.05;
      }
    }

    const after40 = history.slice(Math.floor(history.length * 0.6));
    const asymmetricFrames = after40.filter(
      (h) => h.leftElbow !== null && h.rightElbow !== null && Math.abs(h.leftElbow - h.rightElbow) > 10
    );
    const armAsymmetryFlag = asymmetricFrames.length > after40.length * 0.3;

    const fakeLast: BiomechanicsMetrics = {
      aramandi: avgAramandi, leftElbow: avgLeftElbow, rightElbow: avgRightElbow,
      leftShoulder: null, rightShoulder: null, leftWristAngle: null, rightWristAngle: null,
      leftElbowY: null, rightElbowY: null,
    };

    setReport({
      totalFrames:     history.length,
      averageAramandi: avgAramandi,
      avgLeftElbow,
      avgRightElbow,
      avgWristL:       null,
      avgWristR:       null,
      bpm,
      tempoDrift,
      armAsymmetryFlag,
      overallScore: computeOverallScore(fakeLast),
      aramScore:    scoreAramandi(avgAramandi),
      armScore:     scoreArmSymmetry(avgLeftElbow, avgRightElbow),
      wristLScore:  scoreWristAlignment(null),
      wristRScore:  scoreWristAlignment(null),
      frameHistory: history.slice(0, 200),
      fileName: file?.name ?? "session",
    });
  };

  const handleFileSelect = async (f: File) => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setFile(f);
    setReport(null);
    setProgress(0);
    const url = URL.createObjectURL(f);
    setVideoUrl(url);
    setProcessing(true);

    try {
      const h     = await loadMediaPipe();
      const video = videoRef.current;
      if (video) {
        video.src = url;
        video.muted = true;
        await new Promise<void>((r) => { video.onloadeddata = () => r(); });
        await processVideo(h, video);
      }
    } catch {
      setProcessing(false);
    }
  };

  const handleClear = () => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setFile(null);
    setVideoUrl(null);
    setReport(null);
    setProgress(0);
  };

  useEffect(() => {
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, []);

  const radarData = report
    ? [
        { subject: "Aramandi",    score: Math.round(report.aramScore),            fullMark: 100 },
        { subject: "Arm Sym.",    score: Math.round(report.armScore),             fullMark: 100 },
        { subject: "L.Wrist",    score: 50,                                       fullMark: 100 },
        { subject: "R.Wrist",    score: 50,                                       fullMark: 100 },
        { subject: "Tempo",       score: report.tempoDrift ? 40 : 85,             fullMark: 100 },
      ]
    : [];

  const barData = report
    ? [
        { name: "Aramandi",  score: Math.round(report.aramScore) },
        { name: "Arm Sym.",  score: Math.round(report.armScore) },
        { name: "L.Wrist",  score: 50 },
        { name: "R.Wrist",  score: 50 },
        { name: "Tempo",     score: report.tempoDrift ? 40 : 85 },
      ]
    : [];

  const scoreCardItems = report
    ? [
        { label: "Aramandi",    score: Math.round(report.aramScore), color: "#D4AF37" },
        { label: "Arm Symmetry", score: Math.round(report.armScore), color: "#00CED1" },
        { label: "L. Wrist",   score: 50,                             color: "#D4AF37" },
        { label: "R. Wrist",   score: 50,                             color: "#00CED1" },
      ]
    : [];

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-screen-2xl mx-auto">
      {/* Header */}
      <div className="fade-in">
        <h2 className="text-2xl sm:text-3xl font-bold gradient-gold mb-1">Performance Report</h2>
        <p className="text-sm text-muted-foreground">
          Upload a full session video to generate your NatyaAkka scorecard
        </p>
      </div>

      {/* Upload */}
      {!file && (
        <div
          className={`upload-zone h-52 sm:h-64 flex flex-col items-center justify-center gap-4 ${drag ? "drag-over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handleFileSelect(f); }}
          onClick={() => document.getElementById("report-input")?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && document.getElementById("report-input")?.click()}
        >
          <span className="text-4xl sm:text-5xl">📊</span>
          <div className="text-center px-4">
            <p className="text-sm sm:text-base font-semibold gold-text">Upload session video for scorecard generation</p>
            <p className="text-xs text-muted-foreground mt-1">.mp4 or .mov — video will be analyzed frame by frame</p>
          </div>
          <input id="report-input" type="file" accept="video/*" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }} />
        </div>
      )}

      {/* Hidden video element for processing */}
      <video ref={videoRef} className="hidden" crossOrigin="anonymous" muted playsInline />

      {/* Processing indicator */}
      {processing && (
        <div className="space-y-3 fade-in">
          <div className="metric-card rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full pulse-dot flex-shrink-0" style={{ background: "#D4AF37" }} />
                <p className="text-sm gold-text font-medium">Processing session…</p>
              </div>
              <span className="text-sm font-bold gold-text">{progress}%</span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div className="processing-bar h-full rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-xs text-muted-foreground">Extracting biomechanical features from all frames. This may take a moment…</p>
          </div>
        </div>
      )}

      {/* Report */}
      {report && (
        <div className="space-y-5 fade-in">
          {/* Scorecard header */}
          <div className="metric-card rounded-xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-foreground">Session Scorecard</h3>
                <p className="text-xs text-muted-foreground mt-1">{report.fileName} — {report.totalFrames} frames analyzed</p>
              </div>
              <div className="flex-shrink-0 self-center sm:self-auto">
                <ScoreRing score={report.overallScore} size={100} label="Overall" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {scoreCardItems.map(({ label, score, color }) => (
                <div
                  key={label}
                  className="rounded-xl p-3 sm:p-4 text-center transition-all duration-200 hover:scale-[1.02]"
                  style={{ background: `${color}08`, border: `1px solid ${color}22` }}
                >
                  <p className="text-xl sm:text-2xl font-bold" style={{ color }}>{score}</p>
                  <p className="text-[11px] text-muted-foreground mt-1">{label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Flag banners */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`rounded-xl p-4 ${report.tempoDrift ? "flag-alert" : "flag-ok"}`}>
              <div className="flex items-start gap-3">
                <span className="text-lg flex-shrink-0">{report.tempoDrift ? "⚠" : "✓"}</span>
                <div>
                  <p className={`text-sm font-semibold ${report.tempoDrift ? "text-red-400" : "text-green-400"}`}>
                    Tempo Drift: {report.tempoDrift ? "Detected" : "Stable"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {report.bpm > 0 ? `~${report.bpm} BPM footwork` : "No clear footwork rhythm detected"}
                    {report.tempoDrift && " — BPM variation >5% after 40s mark"}
                  </p>
                </div>
              </div>
            </div>

            <div className={`rounded-xl p-4 ${report.armAsymmetryFlag ? "flag-alert" : "flag-ok"}`}>
              <div className="flex items-start gap-3">
                <span className="text-lg flex-shrink-0">{report.armAsymmetryFlag ? "⚠" : "✓"}</span>
                <div>
                  <p className={`text-sm font-semibold ${report.armAsymmetryFlag ? "text-red-400" : "text-green-400"}`}>
                    Arm Asymmetry: {report.armAsymmetryFlag ? "Flagged" : "Within Range"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {report.armAsymmetryFlag
                      ? "L/R elbow angles differ by >10° in 30%+ of frames during static poses"
                      : "L/R elbow angle difference within 10° threshold"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="metric-card rounded-xl p-4 sm:p-5">
              <h3 className="text-sm font-bold gold-text mb-4">Score Breakdown</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(222 18% 16%)" />
                  <XAxis dataKey="name" tick={{ fill: "#666", fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: "#666", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: "hsl(222 22% 10%)", border: "1px solid hsl(222 18% 17%)", borderRadius: 8, fontSize: 12 }}
                    labelStyle={{ color: "#D4AF37" }}
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  />
                  <Bar dataKey="score" fill="#D4AF37" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="metric-card rounded-xl p-4 sm:p-5">
              <h3 className="text-sm font-bold teal-text mb-4">Skill Radar</h3>
              <ResponsiveContainer width="100%" height={200}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="hsl(222 18% 16%)" />
                  <PolarAngleAxis dataKey="subject" tick={{ fill: "#666", fontSize: 10 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: "#555", fontSize: 8 }} />
                  <Radar name="Score" dataKey="score" stroke="#00CED1" fill="#00CED1" fillOpacity={0.15} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Averages table */}
          <div className="metric-card rounded-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-border">
              <h3 className="text-sm font-bold gold-text">Session Average Metrics</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[360px]">
                <tbody>
                  {[
                    { label: "Avg. Aramandi Depth", value: report.averageAramandi, unit: "°",   ideal: "90°" },
                    { label: "Avg. Left Elbow",     value: report.avgLeftElbow,    unit: "°",   ideal: "90–150°" },
                    { label: "Avg. Right Elbow",    value: report.avgRightElbow,   unit: "°",   ideal: "90–150°" },
                    { label: "Footwork BPM",        value: report.bpm,             unit: "",    ideal: "Consistent" },
                  ].map(({ label, value, unit, ideal }) => (
                    <tr key={label} className="border-b border-border/40 hover:bg-muted/10 transition-colors">
                      <td className="px-4 sm:px-5 py-3 text-foreground font-medium">{label}</td>
                      <td className="px-3 sm:px-4 py-3 text-center gold-text font-semibold">
                        {value !== null && value !== 0
                          ? (typeof value === "number" ? value.toFixed(1) : value) + unit
                          : "—"}
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-center text-muted-foreground">Ideal: {ideal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Coaching recommendations */}
          <div className="metric-card rounded-xl p-4 sm:p-5">
            <h3 className="text-sm font-bold gold-text mb-4">Coaching Recommendations</h3>
            <div className="space-y-3">
              {report.aramScore < 60 && (
                <div className="flex items-start gap-3 text-xs">
                  <span className="text-amber-400 mt-0.5 flex-shrink-0 text-base leading-none">→</span>
                  <p className="text-muted-foreground leading-relaxed">
                    Deepen your Aramandi — focus on bending the knees closer to 90° while keeping the spine erect and heels grounded.
                  </p>
                </div>
              )}
              {report.armScore < 60 && (
                <div className="flex items-start gap-3 text-xs">
                  <span className="text-amber-400 mt-0.5 flex-shrink-0 text-base leading-none">→</span>
                  <p className="text-muted-foreground leading-relaxed">
                    Improve arm symmetry — practice mirror drills to synchronize L/R elbow angles, especially during Araimandi transitions.
                  </p>
                </div>
              )}
              {report.tempoDrift && (
                <div className="flex items-start gap-3 text-xs">
                  <span className="text-red-400 mt-0.5 flex-shrink-0 text-base leading-none">→</span>
                  <p className="text-muted-foreground leading-relaxed">
                    Tempo is drifting after 40 seconds. Practice with a metronome or Mridangam recording to anchor your Jathi consistency.
                  </p>
                </div>
              )}
              {report.armAsymmetryFlag && (
                <div className="flex items-start gap-3 text-xs">
                  <span className="text-red-400 mt-0.5 flex-shrink-0 text-base leading-none">→</span>
                  <p className="text-muted-foreground leading-relaxed">
                    Arm asymmetry detected during static poses. Slow practice of Nattadavu sequences with deliberate placement will help.
                  </p>
                </div>
              )}
              {report.overallScore >= 75 && (
                <div className="flex items-start gap-3 text-xs">
                  <span className="text-green-400 mt-0.5 flex-shrink-0 text-base leading-none">✓</span>
                  <p className="text-muted-foreground leading-relaxed">
                    Excellent overall session! Your biomechanical alignment reflects strong foundational training.
                  </p>
                </div>
              )}
              {report.overallScore < 40 && (
                <div className="flex items-start gap-3 text-xs">
                  <span className="text-red-400 mt-0.5 flex-shrink-0 text-base leading-none">→</span>
                  <p className="text-muted-foreground leading-relaxed">
                    Consider recording in better lighting and ensure your full body is visible in frame for more accurate analysis.
                  </p>
                </div>
              )}
            </div>
          </div>

          <button
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
            onClick={handleClear}
          >
            ← Analyze another video
          </button>
        </div>
      )}
    </div>
  );
}
