let streamSessionActive = false;

export const setStreamSessionActive = (active: boolean) => {
  streamSessionActive = active;
};

export const isStreamSessionActive = () => streamSessionActive;
