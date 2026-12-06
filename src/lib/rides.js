// Lets "Rides near you" in the brief open the map with scooter and e-bike pins
// without threading a callback through every page in between.
import { createContext, useContext } from 'react';

export const RidesMapContext = createContext(null);
export const useShowRidesOnMap = () => useContext(RidesMapContext);
