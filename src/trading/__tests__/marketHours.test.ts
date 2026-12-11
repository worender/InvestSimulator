import { describe, expect, it } from "@jest/globals";

import {
  getMarketSchedule,
  isMarketOpenAt,
  isScheduleAuthoritative,
  resolveNextMarketOpen,
} from "../marketHours";

describe("getMarketSchedule", () => {
  it("traktuje CFD jako sesję futures z przerwą weekendową", () => {
    expect(getMarketSchedule("INDEX", "^GSPC").kind).toBe("futures");
    expect(getMarketSchedule("COMEX", "GC=F").kind).toBe("futures");
    expect(getMarketSchedule("NYMEX", "CL=F").kind).toBe("futures");
    expect(getMarketSchedule("FOREX", "EURUSD=X").kind).toBe("futures");
  });

  it("traktuje krypto i obligacje jako rynek 24/7", () => {
    expect(getMarketSchedule("CCC", "BTC-USD").kind).toBe("always");
    expect(getMarketSchedule("CRYPTO", "ETH-USD").kind).toBe("always");
    expect(getMarketSchedule("OBLIGACJE", "EDO").kind).toBe("always");
  });

  it("zostawia akcje w sesji regularnej", () => {
    expect(getMarketSchedule("NASDAQ", "AAPL").kind).toBe("regular");
    expect(getMarketSchedule("GPW", "PKO").kind).toBe("regular");
  });

  it("tylko rynki ciągłe mają wiążący harmonogram", () => {
    expect(isScheduleAuthoritative(getMarketSchedule("CCC", "BTC-USD"))).toBe(
      true,
    );
    expect(isScheduleAuthoritative(getMarketSchedule("COMEX", "GC=F"))).toBe(
      true,
    );
    expect(isScheduleAuthoritative(getMarketSchedule("NASDAQ", "AAPL"))).toBe(
      false,
    );
  });
});

describe("isMarketOpenAt dla futures", () => {
  // Grudzień 2026, EST = UTC-5. Niedziela 18:00 ET = 23:00 UTC,
  // piątek 17:00 ET = 22:00 UTC.
  const schedule = getMarketSchedule("COMEX", "GC=F");

  it("zamyka rynek w piątek po 17:00 ET", () => {
    expect(isMarketOpenAt(Date.UTC(2026, 11, 4, 21, 59), schedule)).toBe(true);
    expect(isMarketOpenAt(Date.UTC(2026, 11, 4, 22, 1), schedule)).toBe(false);
  });

  it("zamyka rynek w sobotę", () => {
    expect(isMarketOpenAt(Date.UTC(2026, 11, 5, 12, 0), schedule)).toBe(false);
  });

  it("otwiera rynek w niedzielę o 18:00 ET", () => {
    expect(isMarketOpenAt(Date.UTC(2026, 11, 6, 22, 0), schedule)).toBe(false);
    expect(isMarketOpenAt(Date.UTC(2026, 11, 6, 23, 0), schedule)).toBe(true);
  });

  it("handluje w nocy w środku tygodnia", () => {
    expect(isMarketOpenAt(Date.UTC(2026, 11, 2, 3, 0), schedule)).toBe(true);
  });

  it("wyznacza najbliższe otwarcie na niedzielę", () => {
    const saturday = Date.UTC(2026, 11, 5, 12, 0);
    expect(resolveNextMarketOpen(saturday, schedule)).toBe(
      Date.UTC(2026, 11, 6, 23, 0),
    );
    expect(
      resolveNextMarketOpen(Date.UTC(2026, 11, 6, 22, 0), schedule),
    ).toBe(Date.UTC(2026, 11, 6, 23, 0));
  });

  it("zwraca bieżący czas, gdy rynek jest otwarty", () => {
    const monday = Date.UTC(2026, 11, 7, 15, 0);
    expect(resolveNextMarketOpen(monday, schedule)).toBe(monday);
  });
});
