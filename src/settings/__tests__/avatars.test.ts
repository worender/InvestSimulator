import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { ActionSheetIOS, Alert, Platform } from "react-native";
import {
  pickAvatar,
  pickAvatarFromDisk,
  pickAvatarFromLibrary,
  takeAvatarPhoto,
} from "../avatars";

const mockCopy = jest.fn<() => Promise<void>>();

jest.mock("expo-file-system", () => ({
  Paths: { document: "file:///documents" },
  Directory: jest.fn().mockImplementation(() => ({
    exists: true,
    create: jest.fn(),
  })),
  File: jest.fn().mockImplementation((...args: unknown[]) => {
    const uri =
      typeof args[0] === "string"
        ? args[0]
        : `file:///documents/avatars/${String(args[1])}`;
    return {
      uri,
      copy: mockCopy,
    };
  }),
}));

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));

jest.mock("../../notificationBus", () => ({
  NOTIFICATION_GROUPS: { account: "account" },
  notify: jest.fn(),
}));

describe("avatars", () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCopy.mockResolvedValue(undefined);
    (Platform as { OS: string }).OS = "ios";
  });

  afterAll(() => {
    (Platform as { OS: string }).OS = originalOS;
  });

  it("na webie otwiera wybór pliku graficznego z dysku i zwraca base64", async () => {
    (Platform as { OS: string }).OS = "web";
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "blob:http://localhost:8081/avatar",
          base64: "data:image/png;base64,iVBORw0KGgo=",
          mimeType: "image/png",
          name: "avatar.png",
          lastModified: 1,
        },
      ],
    });

    const result = await pickAvatar();

    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        base64: true,
        multiple: false,
        type: expect.arrayContaining(["image/png", "image/jpeg"]),
      }),
    );
    expect(result).toBe("data:image/png;base64,iVBORw0KGgo=");
  });

  it("na iOS wyświetla ActionSheetIOS i pozwala zrobić zdjęcie aparatem", async () => {
    (Platform as { OS: string }).OS = "ios";
    jest
      .mocked(ImagePicker.requestCameraPermissionsAsync)
      .mockResolvedValue({ granted: true } as ImagePicker.PermissionResponse);
    jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///tmp/camera.jpg" } as ImagePicker.ImagePickerAsset],
    });

    const sheetSpy = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation((_options, callback) => {
        callback(0);
      });

    const result = await pickAvatar();

    expect(sheetSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        options: [
          "Zrób zdjęcie",
          "Wybierz z galerii",
          "Wybierz z dysku",
          "Anuluj",
        ],
        cancelButtonIndex: 3,
      }),
      expect.any(Function),
    );
    expect(ImagePicker.launchCameraAsync).toHaveBeenCalled();
    expect(result).toContain("file:///documents/avatars/avatar-");
    sheetSpy.mockRestore();
  });

  it("na Androidzie wyświetla Alert.alert i pozwala wybrać zdjęcie z dysku", async () => {
    (Platform as { OS: string }).OS = "android";
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///cache/picked.webp",
          mimeType: "image/webp",
          name: "picked.webp",
          lastModified: 1,
        },
      ],
    });

    const alertSpy = jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[2]?.onPress?.();
      });

    const result = await pickAvatar();

    expect(alertSpy).toHaveBeenCalledWith(
      "Zdjęcie profilowe",
      "Wybierz źródło zdjęcia",
      expect.arrayContaining([
        expect.objectContaining({ text: "Zrób zdjęcie" }),
        expect.objectContaining({ text: "Wybierz z galerii" }),
        expect.objectContaining({ text: "Wybierz z dysku" }),
      ]),
      expect.objectContaining({ cancelable: true }),
    );
    expect(result).toContain("file:///documents/avatars/avatar-");
    expect(result).toMatch(/\.webp$/);
    alertSpy.mockRestore();
  });

  it("odrzuca nieobsługiwany format SVG przy wyborze z dysku", async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///cache/vector.svg",
          mimeType: "image/svg+xml",
          name: "vector.svg",
          lastModified: 1,
        },
      ],
    });

    const result = await pickAvatarFromDisk();
    expect(result).toBeNull();
  });

  it("zwraca null przy braku uprawnień do galerii lub aparatu", async () => {
    jest
      .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
      .mockResolvedValue({ granted: false } as ImagePicker.PermissionResponse);
    jest
      .mocked(ImagePicker.requestCameraPermissionsAsync)
      .mockResolvedValue({ granted: false } as ImagePicker.PermissionResponse);

    await expect(pickAvatarFromLibrary()).resolves.toBeNull();
    await expect(takeAvatarPhoto()).resolves.toBeNull();
  });
});
