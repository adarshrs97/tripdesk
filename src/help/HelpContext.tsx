import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface HelpState {
  /** Guide mode: page guides shown on every page and info icons highlighted */
  guideMode: boolean;
  setGuideMode: (on: boolean) => void;
  panelOpen: boolean;
  openPanel: () => void;
  closePanel: () => void;
  tourActive: boolean;
  startTour: () => void;
  endTour: () => void;
}

const HelpContext = createContext<HelpState | null>(null);
const KEY = 'starciti_guide_mode';

export const HelpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [guideMode, setGuideModeState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const [panelOpen, setPanelOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);

  const setGuideMode = useCallback((on: boolean) => {
    setGuideModeState(on);
    try {
      localStorage.setItem(KEY, on ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }, []);

  useEffect(() => {
    document.documentElement.toggleAttribute('data-guide-mode', guideMode);
  }, [guideMode]);

  return (
    <HelpContext.Provider
      value={{
        guideMode,
        setGuideMode,
        panelOpen,
        openPanel: () => setPanelOpen(true),
        closePanel: () => setPanelOpen(false),
        tourActive,
        startTour: () => {
          setPanelOpen(false);
          setTourActive(true);
        },
        endTour: () => setTourActive(false),
      }}
    >
      {children}
    </HelpContext.Provider>
  );
};

/** Works outside the provider too (tests, standalone screens): help is then simply off. */
export function useHelp(): HelpState {
  return (
    useContext(HelpContext) || {
      guideMode: false,
      setGuideMode: () => {},
      panelOpen: false,
      openPanel: () => {},
      closePanel: () => {},
      tourActive: false,
      startTour: () => {},
      endTour: () => {},
    }
  );
}
