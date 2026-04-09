import { useState, useRef, useEffect, useCallback } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import MetricCard from "../components/MetricCard";
import {
  computeMetrics,
  computeOverallScore,
  scoreAramandi,
  scoreArmSymmetry,
  type BiomechanicsMetrics,
  type Landmark,
} from "../utils/biomechanics";
import { drawGeometricSkeleton, drawHandJoints, drawAngleAnnotation } from "../utils/skeletonDraw";
import { useVideos } from "../context/VideoContext";


export interface ChartPoint {
  frame: number;
  leftElbow: number;
  rightElbow: number;
}

declare global {
  interface Window {
    Holistic: any;
  }
}

export type ProcessingState = "idle" | "loading" | "processing" | "done" | "error";

export default function LiveAnalysis() {
  const {
    liveFile: file, setLiveFile: setFile, liveUrl: videoUrl, setLiveUrl: setVideoUrl,
    liveMetrics: metrics, setLiveMetrics: setMetrics,
    liveChartData: chartData, setLiveChartData: setChartData,
    liveProcessingState: processingState, setLiveProcessingState: setProcessingState,
    liveFrameCount: frameCount, setLiveFrameCount: setFrameCount,
  } = useVideos();
  const [drag, setDrag] = useState(false);
  const [holistic, setHolistic] = useState<any>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef(frameCount);
  const animRef = useRef<number | null>(null);
  const chartRef = useRef<ChartPoint[]>(chartData);

  const score = computeOverallScore(metrics);

  const loadHolistic = useCallback(async () => {
    if (holistic) return holistic;
    setProcessingState("loading");

    return new Promise<any>((resolve, reject) => {
      const scripts = [
        "https://cdn.jsdelivr.net/npm/@mediapipe/holistic/holistic.js",
        "https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js",
        "https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js",
      ];

      const loadNext = (index: number) => {
        if (index >= scripts.length) {
          setTimeout(() => {
            try {
              const h = new (window as any).Holistic({
                locateFile: (f: string) =>
                  `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${f}`,
              });
              h.setOptions({
                modelComplexity: 1,
                smoothLandmarks: true,
                enableSegmentation: false,
                smoothSegmentation: false,
                refineFaceLandmarks: false,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5,
              });
              setHolistic(h);
              resolve(h);
            } catch (e) {
              reject(e);
            }
          }, 200);
          return;
        }
        if (document.querySelector(`script[src="${scripts[index]}"]`)) {
          loadNext(index + 1);
          return;
        }
        const script = document.createElement("script");
        script.src = scripts[index];
        script.crossOrigin = "anonymous";
        script.onload = () => loadNext(index + 1);
        script.onerror = () => reject(new Error(`Failed to load ${scripts[index]}`));
        document.head.appendChild(script);
      };
      loadNext(0);
    });
  }, [holistic]);

  const processVideo = useCallback(async (h: any) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setProcessingState("processing");
    chartRef.current = [];
    frameRef.current = 0;

    h.onResults((results: any) => {
      if (!canvas || !ctx) return;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 360;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const pose = results.poseLandmarks as Landmark[] | undefined;
      const leftHand = results.leftHandLandmarks as Landmark[] | undefined;
      const rightHand = results.rightHandLandmarks as Landmark[] | undefined;

      if (pose) {
        drawGeometricSkeleton(ctx, pose, canvas.width, canvas.height);

        const m = computeMetrics(pose);
        setMetrics(m);

        if (m.leftElbow !== null && m.rightElbow !== null) {
          const point: ChartPoint = {
            frame: frameRef.current,
            leftElbow: parseFloat(m.leftElbow.toFixed(1)),
            rightElbow: parseFloat(m.rightElbow.toFixed(1)),
          };
          chartRef.current = [...chartRef.current.slice(-49), point];
          setChartData([...chartRef.current]);
        }

        if (m.aramandi !== null) {
          drawAngleAnnotation(ctx, pose[25], m.aramandi, "Aramandi", canvas.width, canvas.height);
        }
        if (m.leftElbow !== null) {
          drawAngleAnnotation(ctx, pose[13], m.leftElbow, "L.Elbow", canvas.width, canvas.height);
        }
        if (m.rightElbow !== null) {
          drawAngleAnnotation(ctx, pose[14], m.rightElbow, "R.Elbow", canvas.width, canvas.height);
        }
      }

      if (leftHand)  drawHandJoints(ctx, leftHand,  canvas.width, canvas.height, true);
      if (rightHand) drawHandJoints(ctx, rightHand, canvas.width, canvas.height, false);

      frameRef.current += 1;
      setFrameCount(frameRef.current);
    });

    const processFrame = async () => {
      if (!video || video.paused || video.ended) {
        setProcessingState("done");
        return;
      }
      await h.send({ image: video });
      animRef.current = requestAnimationFrame(processFrame);
    };

    video.onplay = () => processFrame();
    video.onerror = () => setProcessingState("error");
  }, []);

  const handleFileSelect = (selectedFile: File) => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setFile(selectedFile);
    const url = URL.createObjectURL(selectedFile);
    setVideoUrl(url);
    setChartData([]);
    setFrameCount(0);
    setProcessingState("idle");
    setMetrics({
      aramandi: null, leftElbow: null, rightElbow: null,
      leftShoulder: null, rightShoulder: null,
      leftWristAngle: null, rightWristAngle: null,
      leftElbowY: null, rightElbowY: null,
    });
  };

  useEffect(() => {
    if (videoUrl && processingState === "idle") {
      loadHolistic()
        .then((h) => processVideo(h))
        .catch((e) => {
          console.error("Failed to load MediaPipe:", e);
          setProcessingState("error");
        });
    }
  }, [videoUrl, processingState, loadHolistic, processVideo]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files[0];
    if (f && (f.type.includes("mp4") || f.type.includes("mov") || f.type.includes("video"))) {
      handleFileSelect(f);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFileSelect(f);
  };

  const handleClear = () => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setFile(null);
    setProcessingState("idle");
    setChartData([]);
    setFrameCount(0);
  };

  useEffect(() => {
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, []);

  const armSymmetryScore = scoreArmSymmetry(metrics.leftElbow, metrics.rightElbow);
  const aramScore = scoreAramandi(metrics.aramandi);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-screen-2xl mx-auto">
      {/* Header */}
      <div className="fade-in">
        <h2 className="text-2xl sm:text-3xl font-bold gradient-gold mb-1">Live Analysis</h2>
        <p className="text-sm text-muted-foreground">
          Upload a Bharatanatyam performance video to extract biomechanical features in real time
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left: Video + Canvas */}
        <div className="xl:col-span-2 space-y-4">
          {/* Upload Zone */}
          {!videoUrl && (
            <div
              className={`upload-zone h-56 sm:h-72 flex flex-col items-center justify-center gap-4 ${drag ? "drag-over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={handleDrop}
              onClick={() => document.getElementById("video-input")?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && document.getElementById("video-input")?.click()}
            >
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl transition-transform duration-300 group-hover:scale-110"
                style={{ background: "rgba(212,175,55,0.1)", border: "1px solid rgba(212,175,55,0.3)" }}
              >
                🎬
              </div>
              <div className="text-center px-4">
                <p className="text-sm sm:text-base font-semibold gold-text">Drop video here or click to upload</p>
                <p className="text-xs text-muted-foreground mt-1">Supports .mp4, .mov — max 500MB</p>
              </div>
              <input
                id="video-input"
                type="file"
                accept="video/mp4,video/mov,video/quicktime,video/*"
                className="hidden"
                onChange={handleInputChange}
              />
            </div>
          )}

          {/* Video + Canvas overlay */}
          {videoUrl && (
            <div className="video-container" style={{ minHeight: 280 }}>
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                className="w-full block"
                crossOrigin="anonymous"
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none"
              />
            </div>
          )}

          {/* Status banners */}
          {processingState === "loading" && (
            <div className="rounded-xl p-3 flex items-center gap-3 fade-in" style={{ background: "rgba(212,175,55,0.07)", border: "1px solid rgba(212,175,55,0.22)" }}>
              <div className="w-2.5 h-2.5 rounded-full pulse-dot flex-shrink-0" style={{ background: "#D4AF37" }} />
              <p className="text-sm gold-text">Loading MediaPipe Holistic AI engine…</p>
            </div>
          )}
          {processingState === "processing" && (
            <div className="rounded-xl p-3 flex items-center gap-3 fade-in" style={{ background: "rgba(0,206,209,0.07)", border: "1px solid rgba(0,206,209,0.22)" }}>
              <div className="w-2.5 h-2.5 rounded-full pulse-dot flex-shrink-0" style={{ background: "#00CED1" }} />
              <p className="text-sm teal-text">Analyzing frame {frameCount} — Pose + Face + Hand tracking active</p>
            </div>
          )}
          {processingState === "done" && (
            <div className="flag-ok rounded-xl p-3 flex items-center gap-3 fade-in">
              <span className="text-green-400 text-base flex-shrink-0">✓</span>
              <p className="text-sm text-green-400">Analysis complete — {frameCount} frames processed</p>
            </div>
          )}
          {processingState === "error" && (
            <div className="flag-alert rounded-xl p-3 fade-in">
              <p className="text-sm text-red-400">⚠ Failed to load MediaPipe. Check your internet connection and try again.</p>
            </div>
          )}

          {/* Arm symmetry chart */}
          {chartData.length > 0 && (
            <div className="metric-card rounded-xl p-4 fade-in">
              <h3 className="text-sm font-semibold gold-text mb-3">Arm Symmetry — Elbow Angle (L vs R)</h3>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(222 18% 16%)" />
                  <XAxis dataKey="frame" tick={{ fill: "#555", fontSize: 10 }} label={{ value: "Frame", position: "insideBottomRight", fill: "#555", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#555", fontSize: 10 }} domain={[0, 180]} />
                  <Tooltip
                    contentStyle={{ background: "hsl(222 22% 10%)", border: "1px solid hsl(222 18% 17%)", borderRadius: 8, fontSize: 12 }}
                    labelStyle={{ color: "#D4AF37" }}
                    itemStyle={{ color: "#aaa" }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="leftElbow"  name="Left Elbow"  stroke="#D4AF37" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="rightElbow" name="Right Elbow" stroke="#00CED1" dot={false} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Clear button */}
          {videoUrl && (
            <button
              className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
              onClick={handleClear}
            >
              ← Clear and upload new video
            </button>
          )}
        </div>

        {/* Right: Math Panel */}
        <div className="space-y-4">
          {/* Metrics */}
          <div className="metric-card rounded-xl p-4">
            <h3 className="text-[11px] uppercase tracking-widest text-muted-foreground mb-3 font-medium">
              Geometric Math Panel
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
              <MetricCard label="Aramandi Depth"   value={metrics.aramandi}       color="gold" subtitle="Hip-Knee-Ankle (ideal ~90°)" />
              <MetricCard label="Left Elbow Angle"  value={metrics.leftElbow}      color="teal" subtitle="Shoulder-Elbow-Wrist" />
              <MetricCard label="Right Elbow Angle" value={metrics.rightElbow}     color="teal" subtitle="Shoulder-Elbow-Wrist" />
              <MetricCard label="Left Shoulder"     value={metrics.leftShoulder}   color="gold" subtitle="Hip-Shoulder-Elbow" />
              <MetricCard label="Right Shoulder"    value={metrics.rightShoulder}  color="gold" subtitle="Hip-Shoulder-Elbow" />
              <MetricCard
                label="L. Wrist Alignment"
                value={metrics.leftWristAngle}
                color={metrics.leftWristAngle !== null && Math.abs(metrics.leftWristAngle - 180) > 25 ? "red" : "green"}
                subtitle="Elbow-Wrist axis"
              />
              <MetricCard
                label="R. Wrist Alignment"
                value={metrics.rightWristAngle}
                color={metrics.rightWristAngle !== null && Math.abs(metrics.rightWristAngle - 180) > 25 ? "red" : "green"}
                subtitle="Elbow-Wrist axis"
              />
            </div>
          </div>

          {/* Live score indicators */}
          {metrics.aramandi !== null && (
            <div className="metric-card rounded-xl p-4 space-y-4 fade-in">
              <h3 className="text-[11px] uppercase tracking-widest text-muted-foreground font-medium">
                Live Score Indicators
              </h3>

              {[
                { label: "Aramandi", value: aramScore, color: "#D4AF37", bg: "#D4AF37" },
                { label: "Arm Symmetry", value: armSymmetryScore, color: "#00CED1", bg: "#00CED1" },
                {
                  label: "Overall",
                  value: score,
                  color: score >= 75 ? "#22C55E" : score >= 50 ? "#D4AF37" : "#EF4444",
                  bg:    score >= 75 ? "#22C55E" : score >= 50 ? "#D4AF37" : "#EF4444",
                },
              ].map(({ label, value, color, bg }) => (
                <div key={label}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-semibold" style={{ color }}>{Math.round(value)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.round(value)}%`, background: bg }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Overlay legend */}
          <div className="metric-card rounded-xl p-4">
            <h3 className="text-[11px] uppercase tracking-widest text-muted-foreground mb-3 font-medium">
              Overlay Legend
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-0.5 rounded-full flex-shrink-0" style={{ background: "#00CED1", boxShadow: "0 0 5px #00CED1" }} />
                <span className="text-muted-foreground">Limb connections (Cyan)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: "#D4AF37", boxShadow: "0 0 5px #D4AF37" }} />
                <span className="text-muted-foreground">Pose joints (Gold)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: "#FF4444", boxShadow: "0 0 5px #FF4444" }} />
                <span className="text-muted-foreground">Hand joints (Red)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
