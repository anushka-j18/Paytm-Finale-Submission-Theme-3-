import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { VRMAvatar } from "./VRMAvatar";
import type { MyraaAudioSession } from "../lib/audio";
import type { MyraaEmotion } from "./MyraaCoreVisualizer";

/** Live 3D head-and-shoulders portrait of Myraa (same VRM model as the full-body voice view). */
export function MyraaPortrait({ session = null, characterState = "idle", emotion = "idle", framing = "bust" }: { session?: MyraaAudioSession | null; characterState?: "idle" | "thinking" | "talking"; emotion?: MyraaEmotion; framing?: "bust" | "face" }) {
  const cam = framing === "face" ? { position: [0, 0.99, 0.6] as [number, number, number], fov: 22, target: [0, 0.975, 0] as [number, number, number] }
    : { position: [0, 0.98, 0.95] as [number, number, number], fov: 27, target: [0, 0.94, 0] as [number, number, number] };
  return (
    <Canvas camera={{ position: cam.position, fov: cam.fov }} gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }} dpr={[1, 2]}>
      <ambientLight intensity={1.05} />
      <directionalLight position={[0.6, 1.8, 1.4]} intensity={1.7} color="#fff1e6" />
      <directionalLight position={[-1.2, 1.2, 0.4]} intensity={0.9} color="#d8c4ff" />
      <pointLight position={[0, 1.6, -1]} intensity={1.2} color="#ffe2f0" />
      <OrbitControls target={cam.target} enableZoom={false} enablePan={false} enableRotate={false} />
      <VRMAvatar url="/models/myraa.vrm" activeEmotion={emotion} characterState={characterState} session={session} />
    </Canvas>
  );
}
