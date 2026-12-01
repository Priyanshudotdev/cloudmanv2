import { appendDeploymentLog } from "./db";

export type LogLevel = "info" | "warn" | "error";
export type LogSink = (message: string, level?: LogLevel) => void;

export function deploymentLogSink(deploymentId: string): LogSink {
  return (message, level = "info") => {
    appendDeploymentLog(deploymentId, message, level);
  };
}

export function consoleLogSink(prefix: string): LogSink {
  return (message, level = "info") => {
    const line = `[${prefix}] ${message}`;
    if (level === "error") console.error(line);
    else console.log(line);
  };
}
