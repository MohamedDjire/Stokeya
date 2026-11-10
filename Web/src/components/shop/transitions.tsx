import { forwardRef, type ReactElement, type Ref } from 'react';
import { Slide } from '@mui/material';
import type { TransitionProps } from '@mui/material/transitions';

/** Transition « feuille du bas » pour les dialogues plein écran sur mobile. */
export const SlideUp = forwardRef(function SlideUp(
  props: TransitionProps & { children: ReactElement },
  ref: Ref<unknown>,
) {
  return <Slide direction="up" ref={ref} {...props} />;
});
