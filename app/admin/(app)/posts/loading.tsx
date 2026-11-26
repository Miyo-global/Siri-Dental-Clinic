export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading posts">
      <div className="skel" style={{ height: 40, width: 220, marginBottom: 24 }} />
      <div className="card">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="skel" style={{ height: 44, margin: "8px 0" }} />)}
      </div>
    </div>
  );
}
