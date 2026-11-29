import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

// Atrapa expo-sqlite: przechowuje jeden profil i zapisuje parametry UPDATE-ów.
type MockProfile = {
  id: number;
  username: string;
  pass_hash: string | null;
  avatar_uri: string | null;
  active: number;
  created_at: number;
};

const mockState: { profile: MockProfile; updates: unknown[][] } = {
  profile: {
    id: 5,
    username: "Inwestor",
    pass_hash: null,
    avatar_uri: "file:///avatars/old.png",
    active: 1,
    created_at: 0,
  },
  updates: [],
};

const mockNormalize = (sql: string) => sql.replace(/\s+/g, " ").trim();

const mockDatabase = {
  execAsync: jest.fn(async () => undefined),
  runAsync: jest.fn(async (sql: string, ...params: unknown[]) => {
    if (mockNormalize(sql).startsWith("UPDATE users")) {
      mockState.updates.push(params);
      const [username, avatarUri] = params as [string, string | null];
      mockState.profile = {
        ...mockState.profile,
        username,
        avatar_uri: avatarUri,
      };
    }
    return { lastInsertRowId: 1, changes: 1 };
  }),
  getFirstAsync: jest.fn(async (sql: string) => {
    const statement = mockNormalize(sql);
    if (statement.startsWith("SELECT id, username")) {
      return { ...mockState.profile };
    }
    // isUsernameTaken: żadne inne konto nie ma tej nazwy.
    if (statement.startsWith("SELECT id FROM users WHERE username")) {
      return null;
    }
    return { id: 1 };
  }),
  getAllAsync: jest.fn(async () => []),
  withTransactionAsync: jest.fn(async (task: () => Promise<void>) => task()),
};

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: jest.fn(async () => mockDatabase),
}));

let updateUserProfile: typeof import("../database").updateUserProfile;

beforeAll(async () => {
  const database =
    jest.requireActual<typeof import("../database")>("../database");
  updateUserProfile = database.updateUserProfile;
  await database.initializeDatabase();
});

beforeEach(() => {
  mockState.updates = [];
  mockState.profile = {
    ...mockState.profile,
    username: "Inwestor",
    avatar_uri: "file:///avatars/old.png",
  };
});

describe("updateUserProfile — zdjęcie profilowe", () => {
  it("null usuwa zdjęcie", async () => {
    const updated = await updateUserProfile({ avatar_uri: null }, 5);

    expect(mockState.updates).toEqual([["Inwestor", null, 5]]);
    expect(updated.avatar_uri).toBeNull();
  });

  it("brak pola zostawia obecne zdjęcie", async () => {
    await updateUserProfile({ username: "Nowa nazwa" }, 5);

    expect(mockState.updates).toEqual([
      ["Nowa nazwa", "file:///avatars/old.png", 5],
    ]);
  });

  it("nowy adres zastępuje zdjęcie", async () => {
    await updateUserProfile(
      { avatar_uri: "data:image/png;base64,iVBORw0KGgo=" },
      5,
    );

    expect(mockState.updates).toEqual([
      ["Inwestor", "data:image/png;base64,iVBORw0KGgo=", 5],
    ]);
  });

  it("odrzuca niebezpieczny adres i niczego nie zapisuje", async () => {
    await expect(
      updateUserProfile({ avatar_uri: "javascript:alert(1)" }, 5),
    ).rejects.toThrow();
    expect(mockState.updates).toEqual([]);
  });
});
