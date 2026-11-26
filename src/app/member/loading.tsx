/** Instant placeholder while an app screen loads. */
export default function AppLoading() {
  return (
    <div className="m-body" aria-busy="true" aria-label="Loading" style={{ paddingTop: 16 }}>
      <span className="sk" style={{ height: 26, width: "55%" }} />
      <span className="sk" style={{ height: 120, borderRadius: 16 }} />
      <span className="sk" style={{ height: 90, borderRadius: 16 }} />
      <span className="sk" style={{ height: 90, borderRadius: 16 }} />
    </div>
  );
}
