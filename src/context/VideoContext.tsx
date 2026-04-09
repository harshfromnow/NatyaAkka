import React, { createContext, useContext, useState, ReactNode } from "react";
import type { BiomechanicsMetrics } from "../utils/biomechanics";
import type { ChartPoint, ProcessingState as LiveProcessingState } from "../pages/LiveAnalysis";
import type { SessionReport } from "../pages/Report";

interface VideoContextType {
  liveFile: File | null;
  setLiveFile: (f: File | null) => void;
  liveUrl: string | null;
  setLiveUrl: (u: string | null) => void;
  liveMetrics: BiomechanicsMetrics;
  setLiveMetrics: (m: BiomechanicsMetrics) => void;
  liveChartData: ChartPoint[];
  setLiveChartData: (d: ChartPoint[]) => void;
  liveProcessingState: LiveProcessingState;
  setLiveProcessingState: (s: LiveProcessingState) => void;
  liveFrameCount: number;
  setLiveFrameCount: (f: number) => void;

  practiceFile: File | null;
  setPracticeFile: (f: File | null) => void;
  practiceUrl: string | null;
  setPracticeUrl: (u: string | null) => void;

  benchmarkFile: File | null;
  setBenchmarkFile: (f: File | null) => void;
  benchmarkUrl: string | null;
  setBenchmarkUrl: (u: string | null) => void;

  reportFile: File | null;
  setReportFile: (f: File | null) => void;
  reportUrl: string | null;
  setReportUrl: (u: string | null) => void;
  reportData: SessionReport | null;
  setReportData: (d: SessionReport | null) => void;
  reportProcessing: boolean;
  setReportProcessing: (b: boolean) => void;
  reportProgress: number;
  setReportProgress: (n: number) => void;
}

const VideoContext = createContext<VideoContextType | undefined>(undefined);

export function VideoProvider({ children }: { children: ReactNode }) {
  const [liveFile, setLiveFile] = useState<File | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [liveMetrics, setLiveMetrics] = useState<BiomechanicsMetrics>({
    aramandi: null, leftElbow: null, rightElbow: null,
    leftShoulder: null, rightShoulder: null,
    leftWristAngle: null, rightWristAngle: null,
    leftElbowY: null, rightElbowY: null,
  });
  const [liveChartData, setLiveChartData] = useState<ChartPoint[]>([]);
  const [liveProcessingState, setLiveProcessingState] = useState<LiveProcessingState>("idle");
  const [liveFrameCount, setLiveFrameCount] = useState<number>(0);

  const [practiceFile, setPracticeFile] = useState<File | null>(null);
  const [practiceUrl, setPracticeUrl] = useState<string | null>(null);

  const [benchmarkFile, setBenchmarkFile] = useState<File | null>(null);
  const [benchmarkUrl, setBenchmarkUrl] = useState<string | null>(null);

  const [reportFile, setReportFile] = useState<File | null>(null);
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  const [reportData, setReportData] = useState<SessionReport | null>(null);
  const [reportProcessing, setReportProcessing] = useState<boolean>(false);
  const [reportProgress, setReportProgress] = useState<number>(0);

  return (
    <VideoContext.Provider
      value={{
        liveFile, setLiveFile, liveUrl, setLiveUrl,
        liveMetrics, setLiveMetrics, liveChartData, setLiveChartData,
        liveProcessingState, setLiveProcessingState, liveFrameCount, setLiveFrameCount,
        practiceFile, setPracticeFile, practiceUrl, setPracticeUrl,
        benchmarkFile, setBenchmarkFile, benchmarkUrl, setBenchmarkUrl,
        reportFile, setReportFile, reportUrl, setReportUrl,
        reportData, setReportData, reportProcessing, setReportProcessing,
        reportProgress, setReportProgress,
      }}
    >
      {children}
    </VideoContext.Provider>
  );
}

export function useVideos() {
  const context = useContext(VideoContext);
  if (context === undefined) {
    throw new Error("useVideos must be used within a VideoProvider");
  }
  return context;
}
