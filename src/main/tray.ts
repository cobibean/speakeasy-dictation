import { Menu, Tray, nativeImage } from 'electron';

type TrayHandlers = {
  appName: string;
  openLabel?: string;
  onOpenSettings: () => void;
  onQuit: () => void;
};

let tray: Tray | null = null;
let setPrimaryLabel: ((label: string) => void) | undefined;

// The crease is cut out so the menu bar shows through on both appearances.
// Render this 18 pt path with even-odd fill at 1x and 2x. AppKit tints both.
// M1.24 5.45Q.22 4.55 1.7 4.32L16.02 2.24Q17.54 2 16.96 3.28L11.9 15.25Q11.48 16.26 10.55 15.29L7.8 12.25L4.89 13.38Q4 13.73 4.2 12.66L4.92 8.94ZM3.28 5.54L6.02 8.02L13.35 4.05ZM7.43 9.83L10.98 13.42L14.69 4.96Z
const plane1x = 'iVBORw0KGgoAAAANSUhEUgAAABIAAAASCAYAAABWzo5XAAAABmJLR0QA/wD/AP+gvaeTAAABJ0lEQVQ4jdXSvyuFURzH8Rf3yiBRymLllrrKoLspg0XJwma7JYtBGQz+A5sMLDKYFH+C8mOwMdikTH7EYKBLKdfwfG89bg+XLHzqdHqe8znv8/l+z+GvqemH/h701Y0ujOUzzN1hKMTcm9rUluG/QCWPdqxgIMwdKdM9znGKbVxjHBNoDc8aqpDDTnzsYxoldKaAecwGqObbxVOdTw6beEW5LvoozgJQwWKkfsB6RqmaI+YbFjCM4wBUcSjpF8zFv4EsEMktLqc211LMx0G1A8+jvC81mIKcSG4vrfFYm2oEKqdAdxnx93CFlkagVR9Lu0Mx1oqSHi41gsBRmA8wg0vcoh8beJE82oaalDzMmgqR6gbP2PoO5DMN4VFSauk3IBiR9O+f6B23KkYhu0qLWgAAAABJRU5ErkJggg==';
const plane2x = 'iVBORw0KGgoAAAANSUhEUgAAACQAAAAkCAYAAADhAJiYAAAABmJLR0QA/wD/AP+gvaeTAAACoElEQVRYhe3XX2jVZRzH8dc2N7V0bkJaidrCqSgpEYPowlh1I3gxL4xuM4iuAhkEKQpdCCKCiRBMwVYkpNMri8gLcaA3goVaxCoTimEKaZARuT+ni+ec9pzD8zt/ds7czT7wwDnP8/3z/j7P9/n9zmFOc6pPTbOQsxVd6MZaLMc9fIiHMwXUgtX5pIXE3ViDZzAv4bMZ1+sBasLKKGmcvAttNcS6i6cxkSItVSeezY+N2JD/vA6LakhaTscxQXEPrcLLWG9qe7unkXQCv+JH/IQRofo38WTCflwo8Ld48qX8Qq6GcRsX89W9hz5h9+ZHcZ/Dlwnfyejz2VRVi/FtwvE+ruAk9uENvID27A1C6K2Phd2K441hv7CDhbnerCBP4GpkOCo0aC3qxEH8kyjuRr6YvmjuOxUePUtwKXL4QzjOSmrD28JtKQUZwwFTRzkcrb1TTZWP4evI6QG2Ztg2Ywd+SYDk8D16Ivvno7U/1XBh2oRmi6vcWWLzmnTf5YTeOaK4weGTyOZwtTAFtWAwCjAp3KYeXMgAyeFnbEnEW2aqtybV3p8IR3KsTPJ4jOMQFmbE+iCy/Wo6MAU1CS++cjAjyjf/AtyJ7LfVA0Ro6hTIJAbweAX/txQfaXO9QO8nYMbwSpX+1yK//nphYCgBVHjst1bwfTWy/xtLGwF0MwMohzPSv28KOhfZDjQCZonil2FqDGVAdSt+n21qBFBvBZjCOJWAOhqtDzcCBnZlAPyOz0vmPhUeqNCBv6K11xsFdDwKOo4vsN1UM+8rgRoUrnV/NDeqcvNXrd3Ctd2DFRk2H5VAncCt6PveRsFUq2aclj7af6V/us642nA+AfTZbMAU1I5vSoBenE0geAo/CDCXZ5nlf3XgXeFf6pzm9Ej1H116FlIky/EQAAAAAElFTkSuQmCC';
const createTrayImage = (): Electron.NativeImage => {
  if (process.platform !== 'darwin') return nativeImage.createFromDataURL(iconDataUrl);
  const image = nativeImage.createFromBuffer(Buffer.from(plane1x, 'base64'));
  image.addRepresentation({ scaleFactor: 2, buffer: Buffer.from(plane2x, 'base64') });
  image.setTemplateImage(true);
  return image;
};

export const updateTrayDestination = (setup: boolean): void => {
  setPrimaryLabel?.(setup ? 'Open setup…' : 'Settings…');
};

const iconDataUrl =
  'data:image/png;base64,' +
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAMAAAAoLQ9TAAAAVFBMVEUAAABycnJyc3Nzc3N1dXV2dnZ3d3d6enp7e3t9fX1/f3+AgICBgYGCgoKDg4OFhYWHh4eIiIiJiYmKioqLi4uysrK5ubm8vLy9vb1XqXjqAAAAHXRSTlMAAQIDBAUGBwgJDA0ODxAREhMUFRYXGBkaGxwuSKwAAABPSURBVBjTY2CAAQYGBmZgYIABiwqCkYGBgQFGBiYmRgYWBlYGBgZWBhYGRgZGBoYGTgZGBkYmFgYmJhZGBmYAAAx0QH36lGgJQAAAABJRU5ErkJggg==';

export const createTray = ({
  appName,
  openLabel = 'Settings…',
  onOpenSettings,
  onQuit
}: TrayHandlers): Tray => {
  if (tray) {
    return tray;
  }

  tray = new Tray(createTrayImage());
  tray.setToolTip(appName);

  const activeTray = tray;
  let currentLabel = '';
  setPrimaryLabel = label => {
    if (currentLabel === label) return;
    activeTray.setContextMenu(Menu.buildFromTemplate([
      { label, click: onOpenSettings },
      { type: 'separator' },
      { label: 'Quit', click: onQuit }
    ]));
    currentLabel = label;
  };
  setPrimaryLabel(openLabel);
  tray.on('click', onOpenSettings);
  return tray;
};
