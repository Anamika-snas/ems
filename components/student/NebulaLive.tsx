"use client";

import UnicornScene from "unicornstudio/next";

/** Published Unicorn Studio scene "5-Point Mesh Gradient (Remix)". */
const UNICORN_PROJECT = "YAW40POLoVnRJq0Y8iHm";

/**
 * The real Unicorn Studio scene (WebGL), tinted with the poster's colours
 * through the scene's `color1` … `color5` variables. Loaded only when
 * NEXT_PUBLIC_UNICORN_BACKDROP=true (see NebulaLayer).
 */
export default function NebulaLive({
  variables,
  onLoad,
  onError,
}: {
  variables: Record<string, string>;
  onLoad: () => void;
  onError: () => void;
}) {
  return (
    <UnicornScene
      projectId={UNICORN_PROJECT}
      variables={variables}
      lazyLoad={false}
      scale={0.6}
      dpi={1}
      width="100%"
      height="100%"
      className="st-neb-live"
      onLoad={onLoad}
      onError={onError}
    />
  );
}
