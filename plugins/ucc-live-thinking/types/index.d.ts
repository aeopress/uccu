export type UccLiveThinkingState = {
  id: string | null;
  text: string;
  placed: boolean;
};

declare module 'claude-code' {
  interface PluginState {
    'ucc-live-thinking': {
      live: UccLiveThinkingState;
    };
  }
}
