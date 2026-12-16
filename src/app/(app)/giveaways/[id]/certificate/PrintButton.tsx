"use client";
export function PrintButton() {
  return <button className="btn btn-primary" onClick={() => window.print()}>Download as PDF / Print</button>;
}
