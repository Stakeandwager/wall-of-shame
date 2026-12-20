import { DEMONSTRATION_LABEL } from "@wos/backend";

export function DemoBanner() {
  return (
    <div className="demo-banner" role="note">
      {DEMONSTRATION_LABEL}
    </div>
  );
}

export function DemoTag() {
  return <span className="demo-tag">DEMONSTRATION DATA</span>;
}
