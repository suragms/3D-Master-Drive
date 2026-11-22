import React from "react";

export default function HelloWorld() {
  const handleClick = () => {
    alert("Hello from MasterDrive!");
  };

  return (
    <button
      onClick={handleClick}
      style={{
        padding: "0.5rem 1rem",
        fontSize: "1rem",
        backgroundColor: "#ff6600",
        border: "none",
        borderRadius: "4px",
        color: "#fff",
        cursor: "pointer",
      }}
    >
      Click me
    </button>
  );
}
