import { createContext, useContext } from 'react';
export const CommandContext = createContext<(command: string) => void>(() => {});
export function useCommand() {
  return useContext(CommandContext);
}
