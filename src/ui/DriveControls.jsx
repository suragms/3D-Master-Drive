/**
 * MasterDrive 3D — on-screen steering wheel and pedals.
 *
 * Pointer-driven analog controls for mouse and touch. The component owns only
 * its own local visual state; it forwards partial input to the engine through
 * `actions.setDriveInput`, which merges it with the keyboard and gamepad.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "./icons.jsx";
import "./drive-controls.css";

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false };

/** Pointer capture can already be gone (cancel, lost capture); never let that
 * abort the input reset. */
function releaseCapture(element, pointerId) {
  try {
    element?.releasePointerCapture?.(pointerId);
  } catch {
    /* capture already released by the browser */
  }
}

export default function DriveControls({ actions }) {
  const [input, setInput] = useState(IDLE);
  const state = useRef({ ...IDLE });
  const drag = useRef(null);

  const push = useCallback(
    (patch) => {
      const next = { ...state.current, ...patch };
      state.current = next;
      setInput(next);
      actions?.setDriveInput?.(patch);
    },
    [actions]
  );

  const release = useCallback(() => {
    state.current = { ...IDLE };
    setInput({ ...IDLE });
    actions?.setDriveInput?.(IDLE);
  }, [actions]);

  useEffect(() => {
    const onBlur = () => release();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") release();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, [release]);

  const onWheelDown = (event) => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, steer: state.current.steer };
  };

  const onWheelMove = (event) => {
    if (!drag.current) return;
    event.preventDefault();
    const dx = event.clientX - drag.current.x;
    // Dragging left turns left: the engine treats positive steer as left.
    const steer = clamp(drag.current.steer - dx / 90, -1, 1);
    push({ steer });
  };

  const onWheelUp = (event) => {
    if (!drag.current) return;
    drag.current = null;
    push({ steer: 0 });
    releaseCapture(event.currentTarget, event.pointerId);
  };

  const hold = (key, value) => ({
    onPointerDown: (event) => {
      if (event.button != null && event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      push({ [key]: value });
    },
    onPointerUp: (event) => {
      push({ [key]: key === "handbrake" ? false : 0 });
      releaseCapture(event.currentTarget, event.pointerId);
    },
    onPointerCancel: () => push({ [key]: key === "handbrake" ? false : 0 }),
    onLostPointerCapture: () => push({ [key]: key === "handbrake" ? false : 0 }),
    onContextMenu: (event) => event.preventDefault(),
  });

  const angle = input.steer * 145;

  return (
    <div className="md-drive" aria-label="On-screen driving controls">
      <div className={`md-drive__wheel${input.steer !== 0 ? " is-engaged" : ""}`}>
        <div
          className="md-drive__ring"
          role="slider"
          aria-label="Steering"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={Math.round(input.steer * 100)}
          tabIndex={-1}
          onPointerDown={onWheelDown}
          onPointerMove={onWheelMove}
          onPointerUp={onWheelUp}
          onPointerCancel={onWheelUp}
        >
          <span className="md-drive__rim" style={{ transform: `rotate(${angle}deg)` }}>
            <span className="md-drive__spoke md-drive__spoke--left" />
            <span className="md-drive__spoke md-drive__spoke--right" />
            <span className="md-drive__spoke md-drive__spoke--bottom" />
            <span className="md-drive__hub">
              <span className="md-drive__mark" />
            </span>
          </span>
        </div>
        <span className="md-drive__hint">Drag to steer</span>
      </div>

      <div className="md-drive__pedals">
        <button
          type="button"
          className="md-drive__pedal md-drive__pedal--brake"
          aria-label="Brake"
          aria-pressed={input.brake > 0}
          {...hold("brake", 1)}
        >
          <Icon name="minus" size={16} />
          <span>Brake</span>
          <span className="md-drive__meter" aria-hidden="true">
            <span style={{ transform: `scaleY(${input.brake})` }} />
          </span>
        </button>

        <button
          type="button"
          className="md-drive__pedal md-drive__pedal--throttle"
          aria-label="Throttle"
          aria-pressed={input.throttle > 0}
          {...hold("throttle", 1)}
        >
          <Icon name="bolt" size={16} />
          <span>Throttle</span>
          <span className="md-drive__meter" aria-hidden="true">
            <span style={{ transform: `scaleY(${input.throttle})` }} />
          </span>
        </button>

        <button
          type="button"
          className={`md-drive__pedal md-drive__pedal--handbrake${input.handbrake ? " is-on" : ""}`}
          aria-label="Handbrake"
          aria-pressed={input.handbrake}
          {...hold("handbrake", true)}
        >
          <Icon name="pause" size={12} />
          <span>Handbrake</span>
        </button>
      </div>
    </div>
  );
}
