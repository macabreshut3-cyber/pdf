import { getAccessToken } from './firebaseAuth';

export const createPicker = async (onPick: (fileId: string, name: string) => void) => {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    alert('Please sign in to Google Drive first.');
    return;
  }

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  const showPicker = () => {
    const picker = new (window as any).google.picker.PickerBuilder()
      .addView((window as any).google.picker.ViewId.DOCS)
      .setOAuthToken(accessToken)
      .setCallback((data: any) => {
        if (data.action === (window as any).google.picker.Action.PICKED) {
          const file = data.docs[0];
          onPick(file.id, file.name);
        }
      })
      .setOrigin(pickerOrigin)
      .build();
    picker.setVisible(true);
  };

  if (!(window as any).google?.picker) {
    (window as any).gapi.load('picker', {
      callback: showPicker,
    });
  } else {
    showPicker();
  }
};

export const downloadFileFromDrive = async (fileId: string): Promise<ArrayBuffer> => {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Not authenticated');

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error('Failed to download file');
  }

  return await res.arrayBuffer();
};

export const saveFileToDrive = async (file: File | Blob, name: string, mimeType: string, folderId?: string) => {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Not authenticated');

  const metadata: any = {
    name: name,
    mimeType: mimeType
  };

  if (folderId) {
    metadata.parents = [folderId];
  }

  const formData = new FormData();
  formData.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  formData.append('file', file);

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`
    },
    body: formData
  });

  if (!res.ok) {
    throw new Error('Failed to save file to Drive');
  }

  return await res.json();
};

export const ensureFolderExists = async (folderName: string): Promise<string> => {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Not authenticated');

  const query = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${folderName}' and trashed=false`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id)`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = await res.json();
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder'
    })
  });
  const createData = await createRes.json();
  return createData.id;
};

export const listFilesInFolder = async (folderId: string) => {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Not authenticated');

  const query = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType,size,modifiedTime)&orderBy=modifiedTime desc`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = await res.json();
  return data.files || [];
};

export const deleteFileFromDrive = async (fileId: string) => {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Not authenticated');

  await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
};

export const renameFileInDrive = async (fileId: string, newName: string) => {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Not authenticated');

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'PATCH',
    headers: { 
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ name: newName })
  });
  return await res.json();
};
