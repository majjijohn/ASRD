/**
 * Full-viewport Midnight Aurora & Crystal Glass animated backdrop featuring
 * shifting cosmic gradients, luminous aurora waves, bokeh particles, and horizon hills.
 */
export function AnimatedBackground() {
  return (
    <div className="bg-canvas" aria-hidden="true">
      <div className="bg-mesh" />
      <div className="bg-grid" />

      <div className="bg-aurora bg-aurora-1" />
      <div className="bg-aurora bg-aurora-2" />

      <div className="bg-orb bg-orb-1" />
      <div className="bg-orb bg-orb-2" />
      <div className="bg-orb bg-orb-3" />
      <div className="bg-orb bg-orb-4" />

      <div className="bg-particles">
        <span className="bg-particle p1" />
        <span className="bg-particle p2" />
        <span className="bg-particle p3" />
        <span className="bg-particle p4" />
        <span className="bg-particle p5" />
        <span className="bg-particle p6" />
        <span className="bg-particle p7" />
        <span className="bg-particle p8" />
        <span className="bg-particle p9" />
        <span className="bg-particle p10" />
      </div>

      <svg
        className="bg-hills bg-hills-back"
        viewBox="0 0 1440 260"
        preserveAspectRatio="none"
      >
        <path d="M0,165 C220,95 410,205 640,145 C890,80 1110,185 1440,115 L1440,260 L0,260 Z" />
      </svg>

      <svg
        className="bg-hills bg-hills-front"
        viewBox="0 0 1440 220"
        preserveAspectRatio="none"
      >
        <path d="M0,155 C260,195 460,105 740,148 C1010,190 1230,115 1440,150 L1440,220 L0,220 Z" />
      </svg>
    </div>
  );
}
