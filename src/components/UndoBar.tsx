import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

const VISIBLE_MS = 6000;

interface Offer {
  text: string;
  undo: () => Promise<unknown>;
}

const UndoContext = createContext<(offer: Offer) => void>(() => {});

/** Shows "Archived. Undo" for a few seconds, across whichever screens are open meanwhile. */
export function UndoProvider({ children }: { children: ReactNode }) {
  const [offer, setOffer] = useState<Offer | null>(null);

  useEffect(() => {
    if (!offer) return;
    const timer = setTimeout(() => setOffer(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [offer]);

  const accept = useCallback(async () => {
    if (!offer) return;
    setOffer(null);
    try {
      await offer.undo();
    } catch (error) {
      console.warn('Could not undo', error);
      setOffer({ ...offer, text: 'Could not undo. Try again?' });
    }
  }, [offer]);

  return (
    <UndoContext.Provider value={setOffer}>
      {children}
      {offer && (
        <View className="absolute left-6 right-6 bottom-28 flex-row items-center rounded-2xl bg-ink pl-5 pr-2 py-1 shadow-lg">
          <Text accessibilityRole="alert" className="flex-1 text-canvas text-sm font-semibold">
            {offer.text}
          </Text>
          <TouchableOpacity accessibilityRole="button" onPress={accept} className="px-4 py-3">
            <Text className="text-canvas text-sm font-extrabold underline">Undo</Text>
          </TouchableOpacity>
        </View>
      )}
    </UndoContext.Provider>
  );
}

export const useOfferUndo = () => useContext(UndoContext);
