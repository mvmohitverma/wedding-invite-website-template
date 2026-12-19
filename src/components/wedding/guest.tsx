import { createContext, useContext } from 'react';

/** The guest a personal link was made for (your-domain.example/rahul → "Rahul"), or null on the plain invitation. */
export const GuestContext = createContext<string | null>(null);
export const useGuest = () => useContext(GuestContext);
