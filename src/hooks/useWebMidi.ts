import { useEffect, useRef, useState } from 'react';

export type MidiConnectionState = 'unsupported' | 'initializing' | 'ready' | 'denied';

interface UseWebMidiOptions {
  onNoteOn?: (midi: number, velocity: number) => void;
  onNoteOff?: (midi: number) => void;
}

export function useWebMidi({ onNoteOn, onNoteOff }: UseWebMidiOptions) {
  const [status, setStatus] = useState<MidiConnectionState>('initializing');
  const [devices, setDevices] = useState<string[]>([]);
  const pressedKeysRef = useRef<Set<number>>(new Set());

  const onNoteOnRef = useRef(onNoteOn);
  const onNoteOffRef = useRef(onNoteOff);
  onNoteOnRef.current = onNoteOn;
  onNoteOffRef.current = onNoteOff;

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      setStatus('unsupported');
      return;
    }

    let cancelled = false;
    let midiAccess: MIDIAccess | null = null;

    const handleMidiMessage = (event: MIDIMessageEvent) => {
      const data = event.data;
      if (!data || data.length < 2) return;
      const command = data[0] & 0xf0;
      const note = data[1];
      const velocity = data.length > 2 ? data[2] : 0;

      if (command === 0x90 && velocity > 0) {
        pressedKeysRef.current.add(note);
        onNoteOnRef.current?.(note, velocity / 127);
      } else if (command === 0x80 || (command === 0x90 && velocity === 0)) {
        pressedKeysRef.current.delete(note);
        onNoteOffRef.current?.(note);
      }
    };

    const syncInputs = (access: MIDIAccess) => {
      const names: string[] = [];
      access.inputs.forEach((input) => {
        if (input.state === 'connected') {
          names.push(input.name || 'USB MIDI Keyboard');
          input.onmidimessage = handleMidiMessage;
        }
      });
      setDevices(names);
    };

    navigator
      .requestMIDIAccess({ sysex: false })
      .then((access) => {
        if (cancelled) return;
        midiAccess = access;
        setStatus('ready');
        syncInputs(access);
        access.onstatechange = () => {
          if (!cancelled) syncInputs(access);
        };
      })
      .catch(() => {
        if (!cancelled) setStatus('denied');
      });

    return () => {
      cancelled = true;
      if (midiAccess) {
        midiAccess.onstatechange = null;
        midiAccess.inputs.forEach((input) => {
          input.onmidimessage = null;
        });
      }
    };
  }, []);

  return { status, devices, pressedKeysRef };
}
