# Dokumentacja aplikacji InvestSimulator

## Spis treści

- [1. O aplikacji](#1-o-aplikacji)
- [2. Wykorzystane narzędzia](#2-wykorzystane-narzędzia)
  - [2.1 React Native z frameworkiem Expo, TypeScript](#21-react-native-z-frameworkiem-expo-typescript)
  - [2.2 Yahoo-Finance2](#22-yahoo-finance2)
  - [2.3 SQLite3](#23-sqlite3)
  - [2.4 Wagmi-Charts](#24-wagmi-charts)
  - [2.5 ESLint](#25-eslint)
  - [2.6 Testy jednostkowe Jest](#26-testy-jednostkowe-jest)
  - [2.7 Skaner bezpieczeństwa Trivy](#27-skaner-bezpieczeństwa-trivy-githubworkflowsciyml)
  - [2.8 TypeDoc](#28-typedoc-pełna-dokumentacja-typedocjson)
  - [2.9 Wykorzystanie LLM](#29-wykorzystanie-llm)
- [3. Opis funkcjonalności aplikacji](#3-opis-funkcjonalności-aplikacji)
  - [3.1 Uruchamianie](#31-uruchamianie)
  - [3.2 Strona główna](#32-strona-główna)
  - [3.3 Rynek](#33-rynek)
  - [3.4 Portfolio](#34-portfolio)
  - [3.5 O inwestowaniu](#35-o-inwestowaniu)
  - [3.6 Ustawienia](#36-ustawienia)
  - [3.7 Inne](#37-inne)
- [4. Ograniczenia i świadome decyzje projektowe](#4-ograniczenia-i-świadome-decyzje-projektowe)
- [5. Dynamiczna analiza oprogramowania](#5-dynamiczna-analiza-oprogramowania)
- [6. Napotkane problemy - studium przypadku](#6-napotkane-problemy---studium-przypadku)
- [7. Podsumowanie](#7-podsumowanie)
- [Licencja MIT](#licencja-mit) · [Autorzy](#autorzy)

Powiązana dokumentacja techniczna (`documentation/` i `docs/`):

- [Architektura aplikacji](documentation/architektura.md)
- [Baza danych](documentation/dokumentacja_bazy_danych.md)
- [API Yahoo Finance](documentation/dokumentacja_api_yahoo_finance.md)
- [Logowanie i uwierzytelnianie](documentation/dokumentacja_logowania.md)
- [Dynamiczna analiza oprogramowania](documentation/dynamiczna_analiza_oprogramowania.md)
- [Studium przypadków](documentation/studium_przypadkow_invest_simulator.md)
- [Dokumentacja TypeDoc](docs/index.html)

## 1. O aplikacji

Przedmiotem projektu jest stworzenie aplikacji wieloplatformowej, która umożliwia w wygodny sposób wkroczenie do popularnego w ostatnim okresie świata inwestowania. Celem, który przyścieca twórcom, jest stworzenie aplikacji przyjaznej nowemu użytkownikowi i przyszłemu inwestorowi. Auotrzy chcą, aby początkujący użytkownik nie czuł się zagubiony wkraczając w nowe dla siebie obaszary, a jednocześnie zadbano w aplikacji o to, aby również nieco bardziej zaznajomieni ze światem inwestowania użytkownicy znaleźli coś dla siebie oraz byli w stanie spróbować nowych, wcześniej nieznanych sobie technik inwestowania.  
Bardzo ważnym, głównym motywem przewodnim aplikacji są prostota i wygoda jej użytkowania, tak aby użytkownik wkraczająć do świata finansów nie czuł się zagubiony. Osiągnięcie tego założenia jest szczególnie widoczne w nowoczesnym podejściu do tworzenia portfolio - najważniejszego składnika odpowiedzialnego i bezpiecznego inwestowania. Na portfolio składają się oddzielne filary, których udział jest widoczny i wskazuje na właściwą (bądź nie) dywersyfikację inwestowanych środków. O tym rozwiązaniu więcej w [sekcji 3.4 Portfolio (Filar)](#filar) oraz w [dokumentacji architektury (Portfel)](documentation/architektura.md#portfel).  
Dodatkowo istotne podkreślenia jest również to, że działanie na aktualnych i prawdziwych danych rynkowych pozwala użytkownikowi ocenić realnie, czy przyjęta strategia inwestowania byłaby skuteczna po wprowadzeniu jej w życie. Dodatkową wiedzę, która pozwala odpowiednio zdywersyfikować fundusze oraz opracować własną strategię, można zaczerpnąć prosto z aplikacji, korzystając z przygotowanych artykułów edukacyjnych, a także wzbogacać swoją wiedzę, choryzonty i kontekst do podejmowania świadomych i właściwych decyzji za pośrednictwem aktulanych wydarzeń ze świata gospodarczego i finansowego (nie tylko z Polski!).

## 2. Wykorzystane narzędzia

Ważne dla twórców aplikacji była jej wieloplatformowość, aby można było z niej korzystać w sposób wygodny zarówno w przeglądarce i na urządzeniach moblinych. W tym celu zdecydowano się wybrać technologię, która pozwala to osiągnąć w stosunkowo prosty i przystępny sposób, jednocześnie pozwalając na pełną kontrolę nad wyglądem na poszczególnych typach urzadzeń. Zobacz również [dokumentację architektury](documentation/architektura.md#struktura-katalogów), kod źródłowy w [src/](src/) (w tym [src/components/](src/components/)) oraz wygenerowaną dokumentację TypeDoc ([docs/index.html](docs/index.html)).

### 2.1 React Native z frameworkiem Expo, TypeScript

#### 2.1.1 React Native

Rozwiązaniem, które pozwalało na spełnienie powyższych wymagań projektowych był React Native z frameworkiem Expo. Dzięki temu jeden kod może być natywnie tłumaczony na rozwiązania konkretnych platform: Android, iOS oraz przeglądarki.  
React Native jest bazą, która stworzyła tę aplikację. Za jego pomocą została zaimplementowana logika biznesowa użytkownika oraz stworzono w pełni responsywny interfejs użytkownika specjalnie dostosowany oddzielnie dla użytkowników przeglądarkowych oraz korzystających z urządzeń mobilnych.  
W projekcie wykrzystano charakterystyczne rozwiązania React Native, takie jak budowanie reużywalnych, customowych komponentów czy wbudowaną obłsugę nawigacji opartej na historii wykonywanych operacji AppStack. Wykorzytano także możliwości Reacta do korzystania z natywnych modułów i komponentów charakterystycznych dla danej platformy między innymi wykorzystanie modułu dostępu do logowania biometrycznego czy dostęp do zasobów urządzenia.

#### 2.1.2 Framework Expo

Dużą wartość dodaną do React Native wniósł framework Expo wraz z dedykowanym zestawem narzedzi. Za jego sprawą proces twrzorzenia, testowania, modyfikowania i weryfikowania usterek kodu i programu przebiegał sprawniej i prościej. Za jego pomocą mieliśmy dostęp do bardzo szerokiej gammy bilbiotek, których dużo w tym projekcie wykorzystano (wspomniany dostęp do zasób urządzenia takich jak pliki czy apart, a także logowanie za pomocą komponentów biometrycznych).  
Nieocenioną pomoc w trakcie tworzenia i testowania funkcjonalności aplikacji zapewniło narzędzie Expo Go, które w prosty sposób pozwala na budowanie i otwieranie aplikacji w stanie developerskim na dowolnej platformie i kompatybilnym urządzenia wraz z wykorzystywaniem wbuodwanych w te platformy rozwiązań i modułów dla przykładu charakterystycznych dla Apple i Androida rozwiązań podobnych, a jednoczeście różnych o czym przekonliśmy się w trakcie prac nad projektem, o czym więcej tutaj: [6. Napotkane problemy - studium przypadku](#6-napotkane-problemy---studium-przypadku) oraz w [Studium przypadków - Problemy specyficzne dla systemu Android](documentation/studium_przypadkow_invest_simulator.md#5-problemy-specyficzne-dla-systemu-android).

#### 2.1.3 TypeScript

TypeScript jest pochodną języka JavaScript, którego rozszerza o dodatkowe funkcjonalności szczególnie wykrzystywane w trakcie tworzenia projektu, jak określanie typów danych wejściowych i wyjściowych czy definiowanie parametrów funkcji i określanie wartości zwracanych przed struktury obiektów.  
TypeScript posłużył nie tylko, jak główny język programowania tworzący logikę binzesową i frontend aplikacji (pliki z rozszerzeniami .tsx), ale takze odegrał istotną rolę w tworzeniu, modyfikacji i operacjach na bazie danych, kontroli zachowania aplikacji, czy weryfikacji poprawności wprowadzanych danych i pól formualrzów. Wbudowane w TypeScript funkcjonalności ułatwiły zdecydowanie tworzenie testów jednostkowych oraz weryfikację poprawności ich wykonania.  
Kod utworzony w TypeScirpt jest łatwiejszy w analizie, pozwolił popełnić mniej błędow w trakcie tworzenia oraz umożliwił ich szybkie wykrycie i poprawę w wyniku łatwości pisania i weryfikowania poprawności dziąłania programu za pomocą testów jednostkowych.

W rezultatcie wszystkie powyższe rozwiązania technicze w pełni ze sobą współpracują i uzupełniają się, aby utworzyć program kompletny, dedykowany dla konkretnej platformy oraz bezpieczny dla użytkownika. Dla programisty ułatwieniem są: uproszczenie procesu twórczego, możliwość tworzenia apliacji wieloplatformowej wkładając wysiłek w jeden projekt, łatwość testowania i koserwacji kodu.

### 2.2 Yahoo-Finance2

Yahoo-Finance2 to biblioteka, która jest sercem całej aplikacji. Biblioteka zarządza sesją yahoo i wykorzystuje endpointy udostępnione przez Yahoo w sieci, a niedostępne dane scrapuje z Yahoo Finance za pomocą curl. My, jako klienci bilbioteki musimy uwierzytelnić dostęp do endpointu, a następnie możliwe jest odpytywanie API za pomocą utworzonych zapytań. Obsługę lokalną zapewnia [backend/server.js](backend/server.js) z kolei kliencje odpytywanie i pobieranie wymaganych danych z api definiowane jest przez dwa pliki: [src/api/marketService.ts](src/api/marketService.ts) odpowiadający za dane rynkowe na temat instrumentów finansowych oraz [src/api/newsService.ts](src/api/newsService.ts), który skupia się na pobieraniu i weryfikacji zamieszczanych w serwisie Yahoo Finance artukułów giełdowych, gospodarczych i nierzadko politycznych, które kształtują rzeczywistość rynkową.
Udostępniane przez API dane są w jak najlepszym sensie aktulane na ile pozwala endpoint (dane są opóźnione w różnych interwałach względem rzeczywistych danych giełdowych). Na poterzby edukacyjne aplikacji są one wystarczające i pozwalają wytworzyć wrażenie aktualności i nieprzywidywalności zachowań rynkowych.  
Ważnym punktem tego API jest również korzytanie z dynamicznych danych, które także udostępniane są poprzez endpoint. Z pomocą tego mechanizmu aplikacja jest w stanie korzystać z artykułów udostępnianych w serwise Yahoo Finance (o czym użytkownik jest informowany), które na bieżąco mogą tłumaczyć sentymenty i zachowania rynku, a także generować dynamiczne trendy, które również wynikają z wydarzeń giełdowych i gospodarczych a mogłby umknać twórcom aplikacji, gdyby samodzielnie chcieli zapewnić dostęp do aktualnych a ważnych wydarzeń o zasięgu lokalnym i globalnym, które decydują o ruchach inwestorów i wzrostowi/spadowki poszczególnych instrumentów rynkowych.

> Szczegółowy opis integracji, endpointów i ograniczeń API znajduje się w [Dokumentacji integracji z API Yahoo Finance](documentation/dokumentacja_api_yahoo_finance.md).

### 2.3 SQLite3

SQLite w wersji trzeciej jest lekką i szybką odsłoną bazy danych SQL. Jej niebagatelną i ważną dla twóróców programu cechą charakterystyczną jest to, że pozwala ona na trwałe przechowywanie danych na urzadzeniu bez konieczności tworzenia oddzielnego serwera bazodanowego. Jest to również wyjątkowe rozwiązanie w konteksie tego projektu, ponieważ jest ono natywnie obsługiwane przez urządzenia mobilne (zarówno Andorid, jak i iOS) oraz po pewnych modyfikacjach również na przeglądarkach w wersji webowej aplikacji.  
Samo narzędzie udostępnia programistom wiele istotnych ze względów bezpieczeństwa funkcjonalności pełnoprawnej wersji bazy danych SQL, między innymi wykorzystywane w tym projekcie w sposób szczególny proceduralne wersje zapytań odporne na sql injection czy transakcje. W łatwy sposób pozwala również na obłsugę błędów i wyjatków oraz posiada składnie bardzo podobne do mySQL, z którm zaznajomieni są twórcy aplikacji.  
Narzędzie to umożliwiło autorom na poczynienie pewnych uproszczeń w założeniach programu oraz ominąć pewne problemy, które wynikały z korzystania z danych od innych dostawców (Yahoo-Finance2). Więcej o bazie danych w [Dokumentacji bazy danych](documentation/dokumentacja_bazy_danych.md) (zobacz też [diagram struktury bazy danych](documentation/bada%20danych%2013%20grudnia.svg)).

### 2.4 Wagmi-Charts

Ważną częścią apliacji nastawionej na analizę danych giełodwych są wykresy. Z tego powodu autorzy aplikacji zdecydowali się wykorzystać gotową biliotekę dla React Native od coinjar na licencji MIT.  
Biblioteka dostarcza podstawowo dwa rodzaje wykresów, które oddzilnie renderowane są przez wątek w React UI. Pozwala to na płynny proces ich budowania oraz następnego analizwowania przez użytkownika za pomocą wybranych przez programistę narzędzi. Szczególnie wykorzystywany w projekcie jest wykres świecowy tak charakterystyczny dla aplikacji związanych z giełdą, ponieważ w wygodny sposób prezentuje wiele różnych, ale również istotnych danych.
Samo narzędzie jest bardzo intuicyjne i proste w użyciu, a autor biblioteki zadbał o wyjątkowo dobrze napisaną instrukcję i dokumentację, przez co implenetacja i personaliacja wykresów nie sprawiała zbyt wielu problemów.

> Więcej o problemach z interakcją i dopasowaniem wykresów na wersji Web oraz Androidzie w [Studium przypadków (sekcja 4. Nowy design i nawigacja)](documentation/studium_przypadkow_invest_simulator.md#4-nowy-design-i-nawigacja):
>
> _„Problem z interakcją wykresu: Na Androidzie nie można było poprawnie wybrać pojedynczej świeczki, aby odczytać jej wartości pod wykresem, ponieważ gest przesunięcia kolidował z nawigacją i przewijaniem. Dodatkowo generowane linie pomocnicze (crosshair) miały stałe wymiary niedopasowane do wersji Web.  
> Rozwiązanie: Wprowadzono dynamiczne wyliczanie szerokości kontenera wykresu (`chartWidth`), dzięki czemu linie pomocnicze zawsze pokrywają pełną powierzchnię wykresu niezależnie od platformy i rozdzielczości. Problem z aktywacją gestu rozwiązano przez wymuszenie minimalnego czasu przytrzymania (320 ms) w komponencie `ChartCrosshair`.”_

### 2.5 ESLint

ESLint jest opensourcowym linterem do statycznej analizy oprogramowania, którego wkład w projekt jest nieoceniony. Ten linter, dedykowany dla języków JavaScript i jemu pochodnych, na bieżąco jest w stanie wychwycić błędy, wskazać ich dokładną lokalizację i nierzadko również zaproponować rozwiązanie problemu. Jest łatwy w konfiguracji i w pełni presonalizowalny ([eslint.config.js](eslint.config.js)).  
Zasada (domyślnego) ESLint jest prosta - program przed uruchomieniem jest dzielony przez linter na węzły drzewa składniowego AST. Kolejnym wezłom mogą być zmienne, warunki czy funkcje. Następnie na tak przygotowanym drzewie uruchamiane są zdefiniowane reguły sprawdzające (które można łatwo edytować i wprowadzać własne). Jeśli któryś węzeł łamie określone reguły taka informacja jest przekazywana do programisty jako bład lub jako ostrzeżenie. Niesamowicie wygodną i przydatną funkcjonalnością tego narzędzia jest jego lekkość i szybkość oraz możliwość wpięcia do łańcucha CI/CD zaimplementowanego w repozytorium github, dzięki czemu proces weryfikacji poprawności kodu jest dokonywany automatycznie, na czystej maszynie, nieobarczonej ustawieniami i regułami profilu programisty w jego środowisku deweloperskim.

### 2.6 Testy jednostkowe Jest

Jest jest otwartoźródłowym frameworkiem do testów jednostkowych dla JavaScript (i pochodnych) o dużej liczbie możliwości i narzędzi. Powstał w ramach korporacji Meta a obecnie rozwijany jest przez fundajcę OpenJS. Jego główną siłą jest prostota i skuteczność działania na domyślnych ustawieniach oraz kompatybilność nie tylko z językiem JavaScript ale także bibliotekami i frameworkami dedykowanymi dla JS, jak na przykład wykorzystany w projekcie React Native.  
W aplikacji framework Jest służy przede wszystkim do pokrycia testami jednostowkymi kodu rodzaju backend oraz większości funkcjonalności w ramach frontendu niniejszej aplikacji. Tworzone testy weryfikują logikę biznesową funkcji i modułów na podstawie porównań z oczekiwanymi przez programistów wynikami dla poszczególnych jednostek. W początkowej fazie tworzenia projektu był szczególnie przydatny z racji na możliwość dodawania do jego reguł danych mockowych (nierzeczywistych).  
Interesującą ze względu na testowanie oprogramowania wydawać się może funkcja, która umożliwia określenie pokrycia kodu testami jednostkowymi. W przypadku naszego projektu jest to 72,0% instrukcji (2028 / 2816), 59,8% gałęzi warunkowych (1296 / 2169), 74,7% funkcji (339 / 454) oraz 72,9% wierszy kodu (1899 / 2606) - szczegóły w [Dynamicznej analizie oprogramowania (Pokrycie kodu testami)](documentation/dynamiczna_analiza_oprogramowania.md#26-pokrycie-kodu-testami).

### 2.7 Skaner bezpieczeństwa Trivy [.github/workflows/ci.yml](.github/workflows/ci.yml)

Ze względu na korzystanie z wielu różnych bilbiotek, o których wspomianio wyżej, a także wielu, które wymagane są do poprawengo działania frameworków (a o których istnieniu nawet twórcy nie są w pełni świadomi), istotnym wydawało się wykrzystanie narzędzia, które podłaczone do pipeline CI/CD pozwoli na weryfikowanie na bieżąco bezpieczeństwa aplikacji i wykorzystywanych w projekcie bibliotek, a szczególnie identyfikacji znanych podatności CVE oraz niebezpiecznych podatności programu.  
W przypadku tej aplikacji narzędzie Trivy włączone zostało do pipeline CI/CD na repozytorium na GitHubie i wykonuje regularne weryfikowanie następujących obszarów w ramach plików repozytorium: wykrywanie błędnej konfiguracji, wykrywanie podatności w zależnościach i bibliotekach oraz potencjalnie ujawnionych sekretów. Z punktu widzenia tworzenia niniejszej aplikacji szczególnie ważne wydaje się regularne skanowanie bibliotek i ukrytych w nich podatnościach z powodu ich intensywnego wykorzystywania.  
Ustawienia narzędzia Trivy definiują jego wysoką czułość na wykrywanie wszelkich luk, nie tylko tych określoncyh w CVE priorytetem HIGH, ale również tych najmniejszych, których niebezpieczeństwo istnienia jest nieduże dla aplikacji i przechowywanych przez nią danych. Obecnie narzędzie infromuje programistę o występowaniu podatności, jednak nie blokuje to możliwości procesowania pull requesta oraz merga na główny branch aplikacji `master`. Dodatkowo skaner został skonfigurowany tak, że generuje pełny SBOM z wszystkich wykorzystanych w projekcie zależności i bibliotek ([konfiguracja w CI](.github/workflows/ci.yml#L88-L96)).

<details>
<summary>Fragment wygenerowanego SBOM (CycloneDX - bezpośrednie zależności produkcyjne aplikacji, łącznie 244 komponenty)</summary>

| Pakiet                           | Wersja    | Licencja | PURL                                              |
| -------------------------------- | --------- | -------- | ------------------------------------------------- |
| `@expo/vector-icons`             | `15.1.1`  | MIT      | `pkg:npm/%40expo/vector-icons@15.1.1`             |
| `@react-navigation/native`       | `7.5.0`   | MIT      | `pkg:npm/%40react-navigation/native@7.5.0`        |
| `@react-navigation/native-stack` | `7.20.0`  | MIT      | `pkg:npm/%40react-navigation/native-stack@7.20.0` |
| `eslint`                         | `9.39.5`  | MIT      | `pkg:npm/eslint@9.39.5`                           |
| `eslint-config-expo`             | `58.0.4`  | MIT      | `pkg:npm/eslint-config-expo@58.0.4`               |
| `expo-blur`                      | `58.0.6`  | MIT      | `pkg:npm/expo-blur@58.0.6`                        |
| `expo-crypto`                    | `58.0.9`  | MIT      | `pkg:npm/expo-crypto@58.0.9`                      |
| `expo-device`                    | `58.0.5`  | MIT      | `pkg:npm/expo-device@58.0.5`                      |
| `expo-document-picker`           | `58.0.5`  | MIT      | `pkg:npm/expo-document-picker@58.0.5`             |
| `expo-haptics`                   | `58.0.8`  | MIT      | `pkg:npm/expo-haptics@58.0.8`                     |
| `expo-image`                     | `58.0.19` | MIT      | `pkg:npm/expo-image@58.0.19`                      |
| `expo-image-picker`              | `58.0.10` | MIT      | `pkg:npm/expo-image-picker@58.0.10`               |
| `expo-intent-launcher`           | `58.0.3`  | MIT      | `pkg:npm/expo-intent-launcher@58.0.3`             |
| `expo-local-authentication`      | `58.0.3`  | MIT      | `pkg:npm/expo-local-authentication@58.0.3`        |
| `expo-network`                   | `58.0.6`  | MIT      | `pkg:npm/expo-network@58.0.6`                     |
| `expo-secure-store`              | `58.0.4`  | MIT      | `pkg:npm/expo-secure-store@58.0.4`                |
| `expo-splash-screen`             | `58.0.15` | MIT      | `pkg:npm/expo-splash-screen@58.0.15`              |
| `expo-sqlite`                    | `58.0.19` | MIT      | `pkg:npm/expo-sqlite@58.0.19`                     |
| `expo-system-ui`                 | `58.0.7`  | MIT      | `pkg:npm/expo-system-ui@58.0.7`                   |
| `expo-web-browser`               | `58.1.0`  | MIT      | `pkg:npm/expo-web-browser@58.1.0`                 |
| `react-native-svg`               | `15.16.0` | MIT      | `pkg:npm/react-native-svg@15.16.0`                |
| `react-native-wagmi-charts`      | `3.0.1`   | N/A      | `pkg:npm/react-native-wagmi-charts@3.0.1`         |

</details>

### 2.8 TypeDoc [pełna dokumentacja](docs/index.html) [typedoc.json](typedoc.json)

TypeDoc jest narzędziem do automatycznego generowania dokumentacji kodu źródłowego aplikacji na podstawie struktukry plików oraz rozbudowanych komentarzy kodu, napisanych przez programistę; dedykowane językowi programowania TypeScirpt.  
TypeDoc analizuje komentarze zawrte nad modułami, funkcjami, stałymi czy interfejsami, łączy zawarte w nich deklaracje i powiązania ze strukturą logiczną programu i wynik łaczy w postaci serii powiązanych plików HTML, zgodnie ze standardem JSDoc, dzięki czemu możliwe jest zawieranie i prezentacja nie tylko opisu danego fragemtnu kodu, ale także przyjmowanych parametrów, oczekiwanego zwracanego wyniku czy przykładów.  
Warto zwrócić uwagę, że w porównaniu do innych narzędzi tego rodzaju, dedykowanych innym językom programowania, to narzędzie nie ma funkcjonalności automatycznego generowania pełnego opisu logiki biznesowej aplikacji - opiera sie w tym względzie na komentarzach technicznych programistów oraz analizy powiazań miedzy plikami w strukturze programu. Niemniej wykorzystanie tego narzędzia w projekcie umożliwia łatwiejsze zrozumienie kodu przez innych programistów pracujących obecnie, ale także w przyszłości nad rozwojem niniejszej aplikacji.

### 2.9 Wykorzystanie LLM

W trakcie tworzenia aplikacji wykorzystano różne rodzaje narzędzi sztucznej intelignecji nie tylko w celu tworzenia kodu. Znaczną rolę w procesie tworzenia aplikacji odegrała sztuczna inteligencja w zakresie poznawania możliwych rozwiązań napotkanych problemów, ich głębszej analizy i źródeł występowania, a także analizy otrzymywanych błędów z ESLint czy Expo.  
Ważną rolę AI odegrała również w przypadku wcielania w życie wizji designu aplikacji, przez co proces twórczy mógł być popchany szybką realizacją oczekiwanej (albo i nie) wizji programisty. Narzędzia sztucznej inteligencji pomogły również w poznawaniu nowych narzędzi i nienzancyh dotąd rozwiaząń, pomoc w ich implementacji w kodzie, a także wyjaśnianiu działania poszczególnych funkcji bilbiotek i frameworków.  
Zdecydowanie największą rolę w projekcie AI odegrałao w ramach przygotowania technicznego opisania kodu w postaci komentarzy i przykładów, dzięki czemu projekt tworzony przez zespół posiada jednolitą i konsekwentną strukturę dokumentacji technicznej oraz testów jednostkowych.  
W procesie tworzenia aplikacji wykorzystanie AI odegrało również istotną rolę w zakresie tworzenia i poprawnia kodu zarówno w TypeScript, jak i JavaScript i inne.

## 3. Opis funkcjonalności aplikacji

Celem przyświecającym stworzeniu niniejszej aplikacji było stworzenie darmowego i wygodnego narzędzia sprzyjającemu nauce inwestowania od podstaw dla inwestorów w każdym zakresie zaawansowania. Z tego powodu udostępnione w aplikacji spektrum funkcjonalności jest szerokie i niemal odpowiada komercyjnym konkurentom (co było celowym zabiegiem). [o tym więcej w rozdziale 4. Ograniczenia i świadome decyzje projektowe](#4-ograniczenia-i-świadome-decyzje-projektowe). Przyjętą metodą opisu funkcjonlnośći jest zaprezentowanie głównych funkcjonalności w obrębie wydzielonych paneli aplikacji.

### 3.1 Uruchamianie

Uruchomienie aplikacji InvestSimulator pozawala na zalogowanie się na wcześniej zapamiętane konto, jeśli takie już było dodane. Przy nieistniejącym koncie odbywa się automatyczne logowanie na czyste konto domyślne z podstawowymi ustawieniami i generycznej nazwie.  
Dostęp do każdego konta może być zabezpieczony hasłem oraz również od preferencji użytkownika także autoryzacją biometryczną możliwą za sprawą wykrzystnia React Native.

> Szczegóły przepływu logowania, ekranu `LoginScreen` i zależności między hasłem a biometrią opisano w [Dokumentacji logowania i uwierzytelniania](documentation/dokumentacja_logowania.md).

### 3.2 Strona główna

Po zalogowaniu do aplikacji użytkownik przekierowany jest na stronę główną. Wita go tam panel Pulpitu, który w zbiorczy sposób daje inwestorowi dostep do najważniejszych inforamcji na temat jego konta, portfela inwestycyjnego i innych.  
Na samej górze użytkownik ma bezpośredni dostęp do panelu wyszukiwania interesujących go instrumentów rynkowych (lupa w lewym górnym rogu). Po przeciwnej stronie headera znajduje się skrócony dostęp do inforamcji na temat akutalnie zalogowanego użytkownika - znajduje się tutaj szybki dostęp do zmiany konta i wylogowania oraz bezpośrednie przeniesienie do ustwień konta w zakładce Ustawienia.  
Poniżej występują (lub nie) kolejne moduły zbiorcze:

1. Sekcja portfel - zawiera ogólny wykres przedstawiający bilans głównego portfela konta. Zmiana podglądu bilansu innego portfela w ramach tego samego konta odbywa się za pomocą podwójego klikniecia (lub pojedynczego na web) w komponent z wykresem.
2. Sekcja obserwowane - tutaj znajdują się skrócone opisy dla instrumentów polubionych 'serduszkiem' posortowanych w zależności od ilości interakcji z użytkownikiem. Dla każdego zaobserwowanego instrumentu pokazują się informacje - jeśli inwestor posiada dany instrument swoim portfelu prócz danych ogólnych na temat aktualnej ceny instrumentu jest również zawarta informacja o zysku bądź stracie wyrażone zarówno w procentach, jak i wartościach nominalnych dla instrumentu (danej walucie). Dla nowego konta, dla którego użytkownik nie zaobserwował jeszcze żadnego instrumentu finansowego pojawiają się w tej sekcji domyślne, predefiniowane instrumenty (nie są automatycznie dodane do obserwowanych).
3. Sekcja zapisanych arytukłów - z tego miejsca inwestor może mieć bezpośrednie przekierowanie do oznaczonych przez siebie wcześniej arykułów jako "do przeczytania później".
4. Sekcja warte uwagi - to dynamiczne pobierane z API Yahoo-finance2 instrumenty podzielone na sześć różnych grup tematycznych: zyskujące, zaskakujące, big tech, okazje, rynek CFD oraz kryptowaluty po 3 jednocześnie dla każdej z kategorii. Przedstawiciele pierwszych czterech grup są pobierani bezpośrednio z API, z kolei dla CFD oraz kryptowalut przedstawiciele są losowaniu z predefiniowanych wcześniej przez twórców tematycznych reprezentantów - w ten sposób można na bieżąco przeglądać różne interesujące kategorii z innymi instrumentami. Pełen zestaw przedstawicieli dla tych dwóch kategorii znajduje się w panelu Rynek w odpowiednich kategoriach rynkowych.  
   Instrumety dla konkretnej kategorii prezentowane są następujaco: podana jest akutalna cena akcji jednostkowej, symulowane zachowanie wzrostu bądź spadku wartości akcji jednostkowej w okresie ostatnich 30 dni zaprezentowane na wykresie liniowym oraz wartość odniesienie wartości obecnej akcji jednostkowej do wartości z przed 30 dni.

### 3.3 Rynek

W panelu rynek użytkownik posiada dostęp do najważniejszych właściwości aplikacji nastawionej na inwestowanie, czyli dostęp do najróżniejszych instrumentów finansowych z rynków całego świata.  
W headerze panelu występuje ta sama lupa, która umożliwia przeszukiwanie rynku i odnajdywanie interesujących użytkownika intrumentów finansowych - za pomocą nazwy tickera lub też rozwinięcia nazwy interesującego instrumentu. Wyszukiwana fraza zostaje po przetworzeniu przekazana bezpośrednio do API Yahoo, skąd zbierane są pasujące wyniki.  
W tym panelu występuje też główna sekcja Instrumentów, w której znajdują się następujace ich kategorie: obserwowane, spółki WIG20, firmy o największej kapitalizacji rynkowej na świecie, najważniejsze kontrakty CFD, najważniejsze kryptowaluty, pobierane dynamicznie z API najbardziej zyskujące firmy oraz te, o ktrócyh jest najgłośniej. Występują tutaj kategorie zarówno dynamicznie pobierane z Yahoo, jak zyskujące; kategorie ustawione ręcznie, jak przedstawiciele kontratków cfd czy krypto, a także jedna w pełni personalizowalna lista obserwowanych dostosowująca się do preferencji i wyborów użytkownika. Na tę listę trafiają instrumenty dodane przez użytkownika do ulubinych (o czym w dalszej części) oraz ostatnio odwiedzane, zgodnie z częstością ich odwiedzania.  
Po wybraniu danego instrumentu użytkownik zostanie przekierowany do szczegółowych informacji jego dotyczących w postaci okna modalnego:

1. Zakładka tradingu:

- głównym elementem jest wykres prezentujący zachowanie wartości akcji jednostkowej wybranego instrumentu w czasie. Domyślnymi wartościami są zakres tygodnia oraz interwał wyświetlania 1 godzina. Możliwy zakres wyświetlania mieści się do jednego roku a interwał od pięciu minut do tygodnia. Występują kombinacje zabronione dla interwałów i zakresów wyświetlania.
- po wybraniu opcji powiększenia wykresu świecowego instrumentu pokazują się dodatkowe dane rynkowe, takie jak: wartośc akcji otwarcia, maksimum i minumum w sesji oraz wartść zamknięcia. Wszystkie wykresy są możliwe do podglądu: na osi poziomem wyswietlana jest dokładna data z kolei na pionowej wartości akcji w danym punkcie.
- Pod wykresem znajdują się informacje pomagające podjąć decyzję inwestorską w ramach danego intrumentu giełdowego: obecna wartość akcji jednostkowej wybranego instrumnetu w określonej walucie [patrz ustawienia](#36-ustawienia), liczba posiadanych akcji danego aktywa oraz liczbę wolnych środków w ramach aktualnie wybranego portfela inwestorskiego.
- Z tej pozycji istnieje możliwość dokonania zleceń sprzedaży lub zakupy akcji: sprzedaż lub zakup są obarczone spread'em stąd różnica ceny, wartość na przyciskach umożliwiających dokonanie zleceń odpowiada kwocie, jak zostanie pobrana w celu realizacji złożonego zlecenia (lub jeśli użytkownik uważa za potrzebne odpowiednią tolerancję dla tej wartości w razie wahań rynkowych - o czym w dalszej części); zlecenia można dokonywać zaórwno za kwotę, jak i za ilość aktywa z tolerancją do części setnych akcji (istnieje możliwość dokonywania akcji cząstkowych)
- Dla wybranych instrumentów z kategorii podlegającej handlowaniu z dźwignią i finansowaniem istnieje możliwosć wyboru zamknięcia konkretnej pozycji sprzedaży. W przypadku innych kategorii sprzedaż dokonywana jest zgodnie z kolejką FIFO, czyli w pierwszej kolejności sprzedawany jest najstarszy zakup danego aktywa, jeśli inwestor posiada więcej otwratych pozycji dla danego instrumentu rynkowego.
- Poniżej znajduje się krótka informacja dotycząca danego instrumentu finansowego wraz z termometrem, pozwalającym w prosty sposób ocenić poziom ryzyka zakupu danego instrumentu rynkowego w skali od poziomu niskiego ryzyka do bardzo wysokiego.

2. Zakładka szczegółowych informacji

   Inwestor ma również bezpośredni dostęp do danych technicznych i historycznych dotyczących danego instrumentu finansowego w zakładce szczegółów rynkowych. Każda kategoria aktywa posiada swój szablon, w ramach którego udzielane są ważne i dokładne dane rynkowe na temat wybranego aktywa.  
   Zakładka ta podzielona jest na kilka sekcji tematycznych, które mogą pomóc inwestorowi podjąć świadomoą decyzję zakupową w poszerzonych kontekście rynkowym: podstawowe dane rynkowe, wskaźniki wyceny, historyczne wypłaty zysków (dywidendy), wycena i akcje w obiegu, historyczne wynki giełdowe firmy oraz ewentulane dane dodatkowe udostępnione przez API. Poszczególne inne kategorie aktywów posiadają nieco mniej lub zmodyfikowane dane w ramch wymienionych sekcji.

3. Instrumenty podlegające handlowi

   W ramach korzystania z aplikacji użytkownik może wybierać z nieprzebranej liczby instrumentów finansowych, które zostały podzielone na wybrane kategorie aktywów ze względu na wyróżniający je charakter i poziom ryzyka a także możliwy odmienny sposób handlowania nimi:

- Akcje - możliwe są do zakupu od ręki wyłącznie w czasie otawrcia danego rynku giełdowego, o czym informowany jest inwestor przed oraz tuż przed dokonaniem zlecenia. W innych pozostałych momentach możliwe jest złożenie zlecenia dokonania zakupu bądź sprzedaży z szacowanymi kosztami zakupy lub wartością zysku na podstawie aktualnego kurus instrumunetu. W celu zapewnienia większej niezawodności tego procesu stworzono dwa rozwiązania: wstecznego kupowania po danych historycznych oraz kapitał rezerwowy. Poniższe rozwiązania dotyczą również innych kwalifukujących się kategorii instrumentów.
  - wsteczne kupowanie po danych historycznych - wykonanie zlecenia zachodzi wyłącznie, jeśli użytkownik korzysta z aplikacji, dlatego złożenie zlecenia niekoniecznie może onzaczać jego przeprocesowanie. Aplikacja weryfikuje, kiedy może przeprocesować daną transkację oznaczoną jako oczekującą na realizację w ramach ograniczeń rynkowych. W ten sposób zlecenie może zostać wykonane w innym terminie, tak jak wydarzyłoby się to w aplikacjach komercyjnych ze zleceniami maklerskimi na serwerze.
  - kapitał rezerwowy - ułatwia przeprowadzenie wstecznego kupowania. Dzięki niemu możliwe wahania giełdowe w różnych momentach otwarcia bądź zamknięcia rynku mogą zostać stolerowane w ramach przyjetego przez inwestora marginesu w widełkach plus oraz minus od wartości zlecenia w momencie jego rzeczywistego składania (a nie wykonania).
- Kryptowaluty - różnią się od pozostałych instrumentów tym, że ich rynek jest otwarty ciągle i możliwość dokonywania zleceń na nich jest natychmiastowa. Jest to też inna kategoria aktywów, która pozwala na wykonywanie metody inwestowania określanej mianem shorta oraz wybrania dźwigni finansowej dla danego zlecenia w zakresie od 1x do 5x. Dzięki czemu zarówno początkujący, jak i bardziej doświadczeni inwestorzy będą w stanie realizować swoją wizję inwestowania i uczyć się nowych metod. W związku z tym zaimplementowany został system automatycznej likwiacji pozycji shorta przy osiągnięciu połowy wartości depozytu dźwigniowego pobieranego przy składaniu zlecenia. Kryptowaluty należą do koategorii najbardziej ryzykownych instrumentów giełdowych. Należą do kategorii instrumentów, których pozycję w opisywanej aplikacji można zamknąć dla konkretnego zakupu.
- Kontrakty CFD - są istotną częścią świata inwestowania. Opierają się na mechanizmie spekulacji i można uznać specyfikę inwestowania w nie za podobną, jak w przypadku krytpowalut (ponieważ handelowi kontraktami CFD podlegają waluty na giełdzie FOREX). Z tego powodu tutaj również występują opisane wyżej mechanizmy short-buy oraz automatycznej likwidacji i dźwigni finansowej. Ich zakup możliwy jest wyłącznie w okresie otwarcia nowojorskiej giełdy FOREX, a w związku z ich mniejszą niezależnością od losowych czynników i nieco większą przewidywalnością rynkową niż kryptowaluty można je uznać za nieznacznie bezpieczniejszą opcję niż opisane wyżej kryptowaluty. Należą do kategorii instrumentów, których pozycję w opisywanej aplikacji można zamknąć dla konkretnego zakupu.
- Obligacje - to uważane za najbezpieczniejsze aktywum inwestowania. Warunkiem uzyskania przychodu jest jedynie (a może aż) wypłacalność danego podmiotu, który owy papier wartościowy wydaje za otrzymanie za niego określonej kwoty. Charakteryzują się różnym okresem trwania, stopą zwrotu oraz sposobem naliczania zysków. Ważne jest to, że ich wcześniejsza sprzedaż zwykle wiąże się ze stratą zysków, a nawet potrąceniem dodatkowej opłaty. W omawianej aplikacji wdrożono obecnie występujące w ofercie Narodowego Banku Polskiego obligacje, których różnych charakter został ograniczony do sposobu naliczania odsetek, kapitalizacji oraz czasu trwania (nie uwzględniano mechanizmów pobierania wartości inflacji czy dodatkowych rozwiązań w zwiazku kontaki IKE oraz IKZE). Ich zakup możliwy jest w każdym momencie, natychmiastowo, bez uzwględnienia ograniczeń w ilości wyemitowanych papierów danego rodzaju.
- ETF - najpopularniejsza wersja inwestowania indydualnego, ponieważ oferuje na start w pewnym stopniu zdywersyfikowane portfolio inwerstorskie, a przez co zrzuca nieco odpowiedzalności za komponowanie zdywersyfikowanego portfela z barków (szczególnie początkujacego) inwestora. W ramach aplikacji podlegają innemu filarowi do wkładu budowania portfela i uznawana są za mniej ryzykowne niż inwestowanie w konkretne akcje pojedynczo. Podlegają podobnym warunkom sprzedaży i kupna, co akcje.

4. Dodatkowe mechanizmy

   W ramach aplikacji wprowadzono również dodatkowe rozwiązania nieopisane wyżej, które znacząco wpływaja na wrażenie inwestowania, mogące bardziej odpowiadać rzeczywistości inwestowania w komercyjnych rozwiązaniach maklerskich:

- spread - istnieje różnica w wartości zakupu i sprzedaż danego aktywa. Jest to zależne od waluty i wybranego instrumentu (zwykle wynosi 0,3%).
- opłata za przewalutowanie - dokonywanie zakupy instrumentów, które posiadają inną walutę niż domyślna dla portfela wiąże się z utratą części kwoty na przewalutowanie. Obecnie przewalutowanie między każdymi walutami odbywa się zgodnie z obowiazujacym w momencie przewalutowania kursem walutowym oraz dodatkowym potrąceniem 1,44% od kwoty przewalutowywanej.
- automatyczne pobieranie podatku - zamknięcie pozycji bądź sprzedaż danego instrumentu wiąże się w rzeczywistości z koniecznościa odprowadzenia od zysków dodatkowego podatku w wysokości 19%. W ramach aplikacji pobranie tego podatku odbywa się automatycznie i kwota, która wraca na konto jest w pełni dostępna dla użytkownika.

  O wszystkich powyższych mechanizmach inwestor informowany jest przed, w trakcie lub najpóźniej w podsumowaniu skłdania zlecenia kupna bądź sprzedaży.

### 3.4 Portfolio

Portfolio jest bardzo istotnym panelem, bez którego aplikacja o inwestowaniu byłaby właściwie bezużyteczna.  
W celu zapewnienia elastyczności oraz możliwości testowania różnego rodzaju podejść inwestowania w ramach jedengo konta dodano możliwość dodania do pięciu portfeli. Każdy z nich musi posiadać wybraną dominującą walutę, co wpływa na wcześniej wspomniany mechanizm przewalutowania w związku z różnicami walut - między walutą portfelu a walutą kupowanego instrumentu. Dzięki temu inwestor może stworzyć portfel dedykowany inwestowaniu w konkretny rynek i nie tracić na przewalutowaniach za każdym razem przy wykonywaniu transkacji. Do zmiany między portfelami służy przycisk w lewym górnym rogu panelu Portfolio.  
Po drugiej stronie headera znajduje się menu pozwalające zarządzać danym portfelem. System edycji nie jest rozbudowany i w celu uniknięcia wielu komplikacji wynikających z zmiany waluty portfela oraz usuwaniu istniejących filarów, składających się na portfolio, nie zdecydowano się zaimplementować powyższych możliwości. Dostęne dla użytkownika pozostaje zarządzanie zmianą nazwy portfela (przydatne w przypadku wykonywania transferów), co pozwalana na nadawanie charakterystycznych nazw portfelą, ułatwiając inwestorowi poruszanie się między nimi oraz usuwaniem obecnego portfela z pełną konsekwencją tej decyzji - utrata wszelkich historii operacji i środków. W związku z tym, że jest to symulator edukacyjny twórcy aplikacji mogli sobie na to pozwolić. Pozostałe możliwości zarzązdzania portfelem to:

1. Wpłata - jeśli zostanie dokonana w walucie portfela nie jest pobierana dodatkowa opłata za przewalutowanie, o której wspomniano wcześniej, a która wynosi 1,44%.
2. Wypłata - tutaj również jest ukryty mechanizm przewalutowania. A wartość wypłaty jest ograniczona do ilości funduszy w portfelu.
3. Transfer - umożlwia przelanie funduszy z jednego portfela do drugiego. Konieczne do zrozumienia są następujące rzeczy:
   - transfer jest możliwy tylko przy liczbie co najmniej dwóch portfeli w ramach danego konta,
   - nie można wykonać transferu między portfelami w ramach różnych kont w tej aplikacji,
   - portfelem źródłowym jest ten, na którym została zapoczątkowana operacja transferu, a portfel docelowy jest wskazywny przez użytkownika,
   - istotną rolę odgrywa waluta portfeli, jeśli nie jest ona zgodna podlega ona przewalutowaniu zgodnie z obecnym kursem oraz potrąceniem 1,44% wartości za wykonanie operacji.

W główym oknie panelu znajduje się sekcja z wizualizacją bilansu dla portfela łącznie. Jest tu określona kwota, która obecnie pracuje na giełdzie, kwota środków wolnych gotowych do handlu oraz ogólna wartość portfela wraz z zyskiem/stratą w wartości bezwzględnej oraz w procentowej wartości względnej.  
Główny widok portfela, zbieżny z ekranem powitalnym, prezentuje wynik czasowy danego portfela. Z każdego dnia wykonywany jest _snapshot_, który zbiera informację o zyskach bądź stracie i wiąże je z danym dniem. Następnie wykres prezentuje dane z kolejnych dni na następnych słupkach wykresu. W przypadku, gdy dany dzień wykresu przyniósł zysk (względem zakupu wszystkich instrumentów wchodzących w jego skład) słupek oznaczany jest kolorem zielonym i rośnie ponad oś OX oznaczającą wartość inwestycji odpowiadającą sytuacji braku zysku i straty. Słupki ze stratą rosną w dół i oznaczone są kolorem czerwonym. Zmniejszenie słupka ze stratą oznacza, że portfel w danym okresie osiągnął zysk względem poprzedniego okresu, ale dalej nie jest to zysk względem wpłaconych do inwestycji środków.  
W przypadku, gdy liczba snapshotów przekroczy możliwą do wyświetlenia ilość słupków słupki są agregowane, tak aby nie było ich wyświetlonych więcej niż 20 jednocześnie. W celu poznania szczegółów dla danego snapshotu należy wykonać gest długiego przytrzymania na interesującym inwestora słupku lub w wersji webowej najechanie kursorem.
Poniżej, w sekcji filarów, dokonano rozbicia zbiorczego wyniku na zmienne składowe. W ramach każdego portfelu można aktywować do 5 różnych filarów, które odpowiadają kategorią aktywyów, które opisano w [3.3 (Instrumenty podlegające handlowi)](#33-rynek). Każdy z filarów posiada własne wartości zysku/straty oraz wartość zainwestowanych w daną kategorię środków. Za sprawą takiego podziału użytkownik aplikacji jest w stanie łatwo zarządzać ryzkiem swojej strategii inwestowania oraz nadawć jej określone kierunki rozwoju.

#### Filar

Kazdy portfel podzielony został na pięć różnych kategorii składowych, które odróżniają się od innych charakterem handlowania oraz poziomem ryzyka inwestycji.  
Filar można nazwać mniejszą wersją portoflio, ponieważ każdy z nich posiada własny bilans oraz określenie wartości zysku bądź straty. Ważną informajcą jest to, że nie ma możliwości zakupu konkretnego aktywa bez posiadania właściwego dla niego filaru w portfelu. O braku właściwego filaru użytkownik informowany jest przy próbie dokonania zlecenia konkretnego instrumentu. Istnieje również możliwość samodzielnego aktywowania nowych filarów w ramach danego portfela. Nie jest przewidziana możliwość dezaktywowania części składowych portfeli, natomiast nie ma przeciwskazań do nieinwestowanie w konkretną kategorię aktywów - wówczas bilans filaru będzie wynosił zero i nie będzie miał wkładu w wartość portfela.  
Filar posiada również szczegółowe dane. W szczegółach filarów użytkownikowi prezentowany jest dokładny skład intrumentów wchodzących w filar. Dla każdego aktywa podane są następujace dane: liczba kupionych akcji danego aktywa wraz z datą wykonania zlecenia, wartością wykonanego zlecenia oraz zyskiem bądź stratą. Jeśli dany instrument posiada wiele aktywnych, wykonanych zleceń kupna, wówczas prezentowany jest zbiorczy (średni) zysk oraz wartość zakupy. Istnieje możliwość rozwinięcia listy i poznania szczegółów wszystkich dokonanych zakupów z szczegółami dla konkretnego ze zleceń. W przypadku kategorii aktywów podelgających handlowi z dźwignią i finansowaniem każda ze składowych, zakupionych pozycji posiada własną, wybraną w czasie zakupu wartość dźwigni oraz kwotę, dla której nastąpi automatyczna likwidacja danej pozycji. Wybranie znaku plus pozwala bezpośrednio przenieść użytkownika do szczegółów intrumentu, jak opisano w [3.3 (Zakładka tradingu)](#33-rynek).

> Zobacz też opis warstwy portfela i zleceń w [Architekturze aplikacji](documentation/architektura.md#portfel).

### 3.5 O inwestowaniu

Panel "O inwestowaniu" jest poniekąd kwintesencją edukacyjnego merutium projektu aplikacji. Głównym celem utworzenia tego panelu było zawarcie dla użytkownika podstawowego komendium wiedzy, które ułatwi mu poruszanie się w świecie inwestowania, poznawania nowych strategii inwestowania oraz warunków kształtujących zachowania rynkowe i instrumentów giełdowych.  
Artykuły zawarte w tym panelu podzielono na trzy różne kategorie tematyczne, których wkład w merytorykę aplikacji jest istotny:

1. Artykuły edukacyjne są stworzone przez twórców aplikacji. Ich główny cel to zapoznanie (przede wszystkim początkującego inwestora) z podstawowymi zagadnieniami rynkowymi oraz terminami charakteryzującymi inwestowanie. Z tego powodu w tej kategorii poruszono i wyjaśniono w przystępny sposób między innymi: czym są kryptowaluty, podatki związane z inwestowaniem oraz opisano niektóre strategie inwestowania. Dodatkowo, aby poszerzyć horyzonty oraz zaprezentować inwestorowi inny kontekst zdecydowano się dodać artykuły, ktróre opisują życiorysy najbardziej rozpoznawalnych inwestorów w historii między innymi Warrena Buffeta.  
   Dla każdego artukułu zamieszczono źródła, które posłużyły do stworzenia przystępnej wersji tekstu, jeśli użytkownik czułby niedosyt i chciałby pogłębić wiedzę, bądź odnieść się bezpośrednio do źródła.
2. Artykuły newsowe ze świata pobierane z API są aktualizowane na bieżąco i zawierają najważniejsze oraz najświeższe informacje, które bezpośrednio oraz pośrednio kształtują sentymenty inwestorów na rynkach krajowych i światowych. Warto obserwować najnowsze wydarzenia dotyczące zagadnień gospodarczych, ponieważ poza nadaniem dodatkowego kontekstu i poszerzenia wiedzy inwestorskiej pozwalają na przewidywanie pewnych zachowań rynkowych tuż przed ich wystąpieniem (mogą kształtować decyzję inwestorskie użytkownika). Dla każdego newsu istnieje bezpośredni link do pełnego artykułu.
3. Artykuły newsowe dotyczące tylko Polski autorzy uznali za ważne. Te artykuły również pobierane są z API Yahoo po wcześniejszym przefiltrowaniu przez skrypt [backend/newsQuality.js](backend/newsQuality.js) oraz [src/api/newsService.ts](src/api/newsService.ts). Znajomość wydarzeń dotyczących naszego kraju pozwala nie tylko na analizowanie sentymentów dotyczących spółek giełdowych znajdujących się na Giełdzie Papierów Wartościowych w Warszawie, ale co również może być istotne pozwalają szerzeć spojrzeć na kurs międzywalutowy i dostrzegać problemy wynikające nie tylko z wahań rynkowych dla konkretnych instrumentów, ale także mechanizm naczyń powiązanych dotyczący giełdy i wartości waluty (szczególnie dla niezależnych walut, jakim jest Polski Złoty).

Artykuły pobierane z API Yahoo-Finance2 są na bieżąco odświeżane i codziennie aktualne.  
Arykuły edukacyjne dotyczące zagdanień rynkowych i ogólnie pojętego inwestowania są niezmienne oraz zalecane do zapoznania się jeszcze przed rozpoczęciem inwestowania.  
Wszystkie arykuły edukacyjne można dodawać do zakładki przeczytania na później. Oznaczone w ten sposób artykuły otrzymują czwartą dodatkową kategorię w tym panelu, a także skrót do ich zawartości pojawia się w głównym panelu aplikacji i sekcji zapisanych artykułów [3.2 Strona główna](#32-strona-główna). Ważne jest to, że newsy pobierane z API nie są przechoywane lokalnie na urządzeniu - nie można dodać ich do przeczytania na później, a ich zawartość staje się niedostępna dla użytkownika, jeśli ich treść zostanie usunięta z pamięci podręcznej aplikacji. Odświeżenie newsów z API może zatem spowodwać utratę możliwości zapoznania się z najstarszymi wiadomościami giełodwymi, dotyczącymi kraju bądź globalnie całego świata.

### 3.6 Ustawienia

Zakładka ustawień jest potrzebną a jednocześnie niedocenianą częścią aplikacji, ponieważ nie ma bezpośredniego wpływu na jej funkcjonalność, a jednak w związku z dbaniem o użytkownika i tak zwany User Expierience _(UX)_ nie można pominąć tego elementu w komplentym projekcie.  
Header panelu zawira skrót do zmiany głównego motywu aplikacji na jasny z domyślnego ciemnego. Motyw jasny oznaczany jest ikoną słońca, a ciemny - księżyca. Po durgiej stronie nagłowka znajduje się bezpośrednie przekierowanie do opcji dostępnych dla całej aplikacji, o czym nieco później.  
Na samej górze `ScrollView` wita użytkownika jego zdjęcie profilowe, jeśli zostało ustawione, lub też co najmniej domyślna ikona. Z tego miejsca użytkownik może ogólnie zarządzić swoim kontem - zmienić go na inne lub dodać nowe.  
Poniżej tego zawarte są kolejne sekcje z pogrupowanymi w kategorie bloki ustawień aplikacji, które są na bieżąco nadpisywane i dotyczą danego konta inwestora:

- Wygląd
  - Tryb aplikacji pozwala użytkownikowi na zmianę motywu tła z domyślnego ciemnego, na jasny oraz na odwrót.
  - Rozmiar czcionki wykorzystuje globalną skalę dla wszystkich tekstów w aplikacji. Domyślny wybór jest określany rozmiarem M.
  - Kolor akcentu pozwala użytkownikowi nadanie własnego charakteru dla aplikacji. Jest to motyw przewodni i ma wpływ na wygląd wielu elementów UI w projekcie. Do dyspozycji użytkownika jest domyślna, predefiniowana pula kolorów z możliwością stowrzenia własnej barwy za pomocą kreatora pomociczego barw HSV. Istnieje możliwość dodania do trzech różnych kolorów przewodnich.
- Autoryzacja
  - Nazwa konta pozwala zmienić wyświetlaną nazwę użytkownika. Nie może być ona z inną znajdującą się już w bazie danych.
  - Istnieje możliwość ustawienia hasła blokady dostępu do danego konta za pomocą prostego zabezpieczenia jakim jest hasło użytkownika przechowywane w `localStorage` na Web oraz w bezpiecznym miejscu na urządzeniu moblinym w związku z wykorzystaniem odpowiedniej biblioteki Expo.
  - Istnieje również odrębny moduł umożliwiający dodanie zdjęcia profilowego konta inwestorskiego w aplikacji za pomocą następującyh metod: zrobienie zdjęcia aparatem urządzenia, wybraniem grafiki z pamięci urządzenia bądź z albumu zdjęć. W przypadku wersji na przeglądarkę możliwe jest wybranie pliku o odpowiednim rozszerzeniu i rozmiarze z dysku.
  - Ostania funkcjonalność to autoryzacja biometryczna dostępna tylko na urządzeniach mobilnych. Za jej sprawą możliwe jest odblokowanie dostępu do konta inwestora za sprawą wykorzystania biometrii (FaceID bądź czytnika linii papilarnych). Warto zaznaczyć, że opcja ta wymaga ustawienia hasła do konta, które w przypadku braku możliwości autoryzacji tożsamości metodą bioemtrii pozostaje ostatnią i linią pozwaljąca na dostęp do konta.
- Powiadomienia
  - Główny przełącznik powiadomień umożliwia w łatwy sposób wyłączyć wszystkie powiadomienia wyświetlane przez aplikację. A także łatwo przywrócić je do stanu włączonego. Domyślnie wszystkie powiadomienia są wysyłane do użytkownika.
  - Istnieje kilka kategorii powiadomień, które użytkownik może dowolnie, zgodnie ze swoimi preferencjami, wybrać jako oczekiwane do odbierania. Wśród dostępnych wyróżnia się powiadomienia dla: portfela, rynku, newsów i arytkułów oraz transkacji giełdowych. W obecnej wersji aplikacji niedostępna jest opcja otrzymywania przypomnień dla cyklicznych wydarzeń, ponieważ te nie zostały zaimplementowane.
- Ustawienia rynku
  Ostatnia kategoria ustawień pozwala na wybór konta wielowalutowego. Po wybraniu tej opcji użytkownik będzie widział i operował w cenach takich, w jakich dane instrumenty giełdowe występują na rynku. Jeśli ta opcja nie jest zaznaczona, wówczas użytkownik ma możliwość wyboru, jaka waluta będzie domyślne wyświetlana i przeliczana dla wszystkich instrumentów finansowych aplikacji: Euro, Polski Złoty oraz Dolar Amerykański.  
   Bieżący kurs dla złotówki względem euro oraz dolara można sprawdzić ponieżej tej opcji i poprosić o odświeżenie danych zgodnie z najnowszym kursem dla tych walut.

Ostatnia sekcja ustawień jest po części segmentem eksperymentalnym i wymaganym. W jednej części pozwala na terminalne zarządzanie kontem użytkownika - to w tym miejscu jest możliwość dokonania usnięcia konta. Należy pamiętać, że ta operacja jest kompletnie nieodwracalna, a jako że aplikacja jest tworem wyłącznie lokalnym, twórcy mogli taką opcję zaoferować. Operację tę należy potwierdzić hasłem do konta, jeśli takie zostało wcześniej ustawione.  
Inną opcją jest zwyczajne wylogowanie z aplikacji i przejście do okna logowania z możliwością wyboru konta lub utworzenia nowego.  
Ważne jest to, że nie jest możliwe usunięcie konta w przypadku, gdy na urządzeniu istnieje tylko jedno konto. Dokonać usunięcia danego konta należy wówczas dodać nowe konto, a obecne będzie wówczas możliwe od usunięcia.

Pozostałymi operacjami, które można wykonać są operacj deweloperskie i eksperymetalne, które ułatwiały pracę nad programem w czasie jego powstawania. Usunięcie bazy danych zeruje wszystkie tabele i tworzy konto podstawowe identyczne temu, które jest domyślnie zainicjalizowane na nowym buildie aplikacji. Operacja ta nie jest odwracalna, a w procesie tworzenia umożliwiała ponownie inicjalizować zmienioną w kodzie lokalną bazę danych z nowymi tabelami i relacjami. Przycisk testowania bazy danych, również czyści całą bazę danych do ustawień domyślnych, tworzy przykładowe dane, na których dokonywane są testy dynamiczne. Ta opercja również nie jest odwracalna, dlatego nie należy jej wykonywać w trakcie normalnego użytkownia aplikacji.

### 3.7 Inne

#### Filrtowanie newsów

Pobieranie danych z API yahoo-finance2 obarczone jest pewnymi problemami. Twórcy przekonali się o tym w trakcie próby pobierania dynamicznych newsów z serwisu Yahoo ([3.5 O inwestowaniu](#35-o-inwestowaniu)).  
Pozyskiwane w ten sposób dane często były niekompletne, ucięte oraz dostarczały mało dokładnych informacji z niewielką liczbą treści. Rozwiązaniem tego problemu było stworzenie odpowiednich funkcji filtrujących dane pobierane z endpointa API. W ten sposób:

- artykuły wartościowe z treścią zasługującą na dodanie do aplikacji zostały oddzielone o niekomplentych, uciętych newsów, często z samymi, małomówiącymi użytkownikowi nagłówkami.
- odsianio wiadomości dotyczące Polski i w ten sposób można było wydzielić odrębną kategorię newsów dotyczących największych polskich spółek i polskich spraw.

Powyższe efekty osiągnięto przez weryfikajce długości treści zwracanej przed endpoint w ciele newsa oraz wykrywanie polskich znaków diakretycznych w udostępnianych wiadomościach. Niestety opieranie się na tagach oraz kategoryzowaniu wiadomości przez sam serwis informacyjny Yahoo było niewiarygodne i często wiadomości dotyczące Polski nie miały z nią wiele wspólnego.

#### Przechowywanie historycznych danych giełdowych

Bardzo ważnym elementem aplikacji z lokalną bazą danych jest opieranie się na danych historycznych, ponieważ dostęp do najświeższych danych po pierwsze nie jest bezpośrednio aktualny i "na żywo", a po drugie nie istnieje realny bufor danych, z którego można byłoby pobierać dane historyczne do budowania, jakby nie patrzeć, aplikacji opierającej się w głównej mierze na danych pobieranych od zewnętrznego dostawcy (Yahoo).  
W celu zaradzenia tym problemom zdecydowano się na wykonywanie cache danych giełdowych co określony czas (zapytanie do Yahoo jest powtarzane, co 5 minut lub częściej na żądanie użytkownika). Te dane trafiają do pamięci podręcznej aplikacji i znikają po jej odświeżeniu. Natomiast wiele pomaga to w wyświetlaniu stosunkowo aktualnych danych użytkownikowi bez konieczności oczekiwania na dane od zewnętrznego dostawcy, co jest obarczone nie tylko ryzykiem przeciążenia endpointa i utraty części danych, ale także ograniczeniami w samym API (którego nie udało nam się zbadać).  
Natomiast nie wszystkie dane możliwe były do przechowywania w pamięci podręcznej dlatego drugim frontem zabezpieczającym dane z API jest przechowywanie danych historycznych bezpośrednio w lokalnej bazie danych. W ten sposób zapiswane są tylko poprzednio cacheowane dane, dzięki czemu rozmiary bazy danych nie urosną do niewyobrażalnych, a dodatkowo jest szansa, że użytkownik do celu analizy będzie wymagał danych, które zostały przchowane właśnie w bazie, bez konienczości odpytywanie o te dane endpointu.

#### Offline mode oraz haptyka

Powyższy mechanizm został zastosowany w przypadku dostępu do aplikacji bez dostępu do internetu. Zostaje wówczas udostępniona użytkownikowi możliwość korzystania z funkcjonalności aplikacji z ważnym obostrzeniem, że wyświetlone dane są historyczne i nieaktualne. Do celów analizy historycznych danych giełodwych lub zwykłej weryfikacji posiadnaych funduszy i instrumentów finansowych jest to akceptowalne i wygodne rozwiązanie.  
Warto dodać, że wykorzystania w tym celu biblioteka Expo automatycznie obsługuje ponowne połaczenie z internetem i pozwala na korzystanie z aplikacji bez konieczności jej przeładowywania.

Ze względu na wspomniany wcześniej _UserExperience_ wydawało się mieć pozytywne wrażenie zaimplementowanie wibracji, które dają użytkownikowi informację zwrotną na temat korzystnaia z aplikacji. Dzięki temu użytkownik lepiej czuje produkt i jest w stanie doświadczyć więcej z aplikacji, ponieważ przestaje ona być suchym programem narzędziowym opratym na wybieraniu odpowiednich przycisków i pól tekstowych.  
Wibracje są zaimplementowane w takich elementach UI:

- gest na wykresach świecowych i wykresie bilansu portfela,
- powiadomienia,
- wyboru instrumentu, zakładek, ulubionych, anulowania zlecenia,
- akcji w panelu handlu,
- potwierdzeń wykonań akcji,
- przy logowaniu.

## 4. Ograniczenia i świadome decyzje projektowe

Niniejszy projekt z góry posiadał pewne ogranicznenia, których jako rzeczywiści deweloperzy nie mogliśmy przeskoczyć w sposób łatwy oraz bez ponoszenia znacznych nakładów finansowych. Korzystanie z narzędzi udostępnionych przez Expo umożliwiło na osiągnięcie wielu niedostępnych wcześniej funkcjonalności, natomiast nie wszystkie problemy pozowliło rozwiązań. Najważniejszym z nich jest z pewnością możliwość korzystania z pełnej wersji aplikacji tylko za sprawą strony internetowej, ponieważ buildy deweloperskie na urządzenia mobilne Apple wymagają płatnych kont, a publikowanie w sklepie Google Play na Andoird, może i mniej obostrzone, wymaga przeprowadzenia wielu poprawek, aby pozytywnie przejść weryfikację.  
Mimo, iż aplikacja może wydawać się produktem niemal kompletnym, to należy jasno podkreślić, że do takiej wersji jest jej niestety daleko, a prezentowana wersja, chociaż działająca zgodnie z założeniami, ciągle ustępuje komercyjnym rozwiązaniom.

### 4.1 Powiadomienia (push)

Wiążącym twórcom ręce w tym przypadku problemem był brak dostępu do publicznego serwera, który mógłby (po właściwej konfiguracji usług EAS) zapewnić dostęp do takiej funkcjonalności. Zespół powiązanych ze spobą składowych zmusił na do porzucenia tego pomysłu, a jendocześnie oddaliło to aplikację od innych gotowych produktów tego typu.

### 4.2 Aplikacja standalone na urządzenia mobilne

W tym przypadku zagadnienie jest równie proste, jednak z perspektywy twórców nie było konieczne do wdrożenia. Dzięki wykorzystaniu narzędzia Expo i Expo Go testowanie i korzystanie z aplikacji stało się jak najbardziej możliwe i przyjemne. Znacznym ograniczeniem jest możliwość korzystania z niej tylko w połaczeniu z serwerem pośredniczącym z endpointem Yahoo-finance-2 stawianym w procesie deweloperskiego buildu na lokalnej maszynie. Applikacja standalone dopuszczałaby do nadmiernego wykorzystywania endpointa API oraz utrudniłaby znacząco proces debugowania i zarządzania rozwojem `/backend`.

### 4.3 Dokładność i aktualność danych giełdowych

Ogracznienie płynące z dostępu do danych giełdowych pochodzących od zewnętrznego, darmowego i sakcjonowanego dostawcy sprawiają, że aktualność i dokładność danych jest nie tyle, co dyskusujna, ale nie w pełni wystarczająca na rzeczywistą symulację ruchu giełdowego. Pewne i nieregularne odstępy w danych dla wybranych instrumentów niezależne od twórców wprowadzają dodatkowe zamieszanie i zmuszają do odejścia od perfekcji odwzorowania zachowań aplikacji podobnego rodzaju.  
Wybór dostawcy usług był świadomy, ponieważ istotnym elementem aplikacji jest jej wartość merytoryczna i edukacyjna, która płynie również z dynamiki rynku i wiadomości udostępnianych przez wspomniany endpoint. Natomiast w strefę kompromisu weszły wówczas zagadnienia dokładności i aktualności danych. Nieakceptowalne było znaczne ograniczanie dostępu do danych giełdowych, czy pozbycie się sekcji dynamicznych danych, stąd decyzja mimo iż nie zapewniała idealnego rozwiązania to pozowliła na stowrzenie tej, jakby nie patrzeć, całkiem nieźle symulującej realia inwestowania aplikacji (darmowej!).

### 4.4 Operacje giełdowe

Operacje giełdowe, a dokładnie ich pewna specyfika również związana jest bezpośrednio z zrezygnowania z korzystnia z zewnętrznego serwera, który posiadałby kolejkę zleceń oraz odpowiadał za ich realizację. W obecnym rozwiązaniu rolę serwera zmuszony był przejąć sam klient, stąd nie było możliwości dokonywania operacji handlu na rynkach giełdowych w czasie braku aktywnego urządzenia użytkownika.  
W związku z tym zaimplementowano rozwiązanie pozwalające na symulację działania serwera. Zlecone operacje trafiają do kolejki zleceń na urządzeniu (bazy danych), a próba ich zrealizowania odbywa się za każdą inicjalizacją aplikacji. W ten sposób za każdym uruchomieniem instancji istnieje symulacja pobierania danych z serwera zarówno pod względem realizacji zaległych zleceń po danych historycznych, jak i otrzymywania zakolejkowanych i powiązanych z nim powiadomień.

### 4.5 Blokada wielu instancji w aplikacji webowej

Wersja przeglądarkowa aplikacji posiada tę różnicę względem emulatora Expo, że dostęp do inicjalizowanej bazy jest wspólny dla wielu instacji w kartach przeglądrki. W zwiąkzu z brakiem możliwości zarządzania sesja a ryzkiem dostępu do pewnych danych w bazie danych za pomocą wielu różnych instacji w tym samym czasie konieczne było zablokowanie tej możliwości. Z tego powodu dostęp do panelu aplikacji na przeglądarce dostępny jest jedynie z pojedynczego okna jednocześnie.

## 5. Dynamiczna analiza oprogramowania

Pełny raport z dynamicznej analizy oprogramowania znajduje się w osobnym dokumencie: [documentation/dynamiczna_analiza_oprogramowania.md](documentation/dynamiczna_analiza_oprogramowania.md).

- [Testy jednostkowe i pokrycie kodu](documentation/dynamiczna_analiza_oprogramowania.md#2-testy-jednostkowe)
- [Testy integracyjne](documentation/dynamiczna_analiza_oprogramowania.md#3-testy-integracyjne)
- [Testy funkcjonalne](documentation/dynamiczna_analiza_oprogramowania.md#4-testy-funkcjonalne)
- [Testy wydajnościowe](documentation/dynamiczna_analiza_oprogramowania.md#5-testy-wydajnościowe)
- [Debugowanie i logowanie](documentation/dynamiczna_analiza_oprogramowania.md#6-debugowanie)

## 6. Napotkane problemy - studium przypadku

Szczegółowy opis napotkanych problemów, decyzji projektowych i ewolucji aplikacji znajduje się w dokumencie: [documentation/studium_przypadkow_invest_simulator.md](documentation/studium_przypadkow_invest_simulator.md).

- [Faza 1: Prototypowanie i wybór źródeł danych](documentation/studium_przypadkow_invest_simulator.md#faza-1-prototypowanie-i-wybór-źródeł-danych)
- [Faza 2: Przebudowa UI/UX i wersja webowa](documentation/studium_przypadkow_invest_simulator.md#faza-2-przebudowa-uiux-i-wersja-webowa)
- [Faza 3: Ewolucja bazy danych](documentation/studium_przypadkow_invest_simulator.md#faza-3-ewolucja-bazy-danych)
- [Faza 4: Bezpieczeństwo, logika biznesowa i edukacja](documentation/studium_przypadkow_invest_simulator.md#faza-4-bezpieczeństwo-logika-biznesowa-i-edukacja)
- [Faza 5: Ostatnie szlify i tryb offline](documentation/studium_przypadkow_invest_simulator.md#faza-5-ostatnie-szlify-i-tryb-offline)

## 7. Podsumowanie

### 7.1 O projekcie

Praca nad niniejszym projektem z pewnością w rezultacie przekroczyła zakładany na początku poziom wysiłku, skomplikowania i wykorzystania dotychczasowej wiedzy. Autorzy mimo hobbystycznego zajmowania się zagadnieniem inwestowania i chętni utworzenia własnej aplikacji odpowiadającej im wymaganiom napotkali wiele problemów i ograniczeń, o których wspomniano w tym dokumencie. Niemniej projekt spełenia większość wymagań zakładanych przed rozpoczęciem właściwych prac i pomimo wielu zmian i odkrytych niespodzianek stworzona aplikacja jest kompletna i symulowanie prostych strategii inwestycyjnych jest możliwe i (co może zaskoczyć), autorzy sami chętnie skorzytają z tego projektu do użytku prywatnego!

### 7.2 Nauka

W ramach projektu każdy z członków zespołu zmuszony został do poszerzenia posiadanej wiedzy nie tylko w zakresie inwestowania, ale również w wykorzystaniu technologii tworzenia natywnych aplikacji wieloplatformowych. Szczególnie wartościowe były zagadnienia zarządzania pracą, współpraca oraz podziałem obowiązków i praca w grupie, a zdobyte doświadoczenie na pewno pozytwnie wpłynie na pewność siebie twórców, poszerzy zdobytą wiedzę oraz poszerzy horyzonty za sprawą łączenia przyjemnego z pożytecznym.  
Warto również wspomnienieć o zagadnieniu dynamicznej analizy oprogramowania. W trakcie tworzenia oprogramowania każdy dostrzegł jej istotną rolę w procenie nie tylko tworzenia nowych elementów, ale przede wszystkim analizowaniu już stworzonych struktur, powiązań między nimi, bezpieczeństwa oraz wydajności systemu jako zbioru współpracujących ze sobą ściśle elementów odpowiadających za różne funkcje, polegające na sobie i korzystajace z siebie nawzajem oraz problemami i konsekwencjami z tego wypływającymi.

### 7.3 Wkład w projekt

_Wojciech Guziewski_

- Stworzenie warstwy serwerowej pośredniczącej w komunikacji z zewnętrznym API yahoo-finance2, zabezpieczonej mechanizmem uwierzytelniania opartym na tokenach JWT.
- Opracowanie dokumentacji technicznej opisującej implementację oraz sposób obsługi biblioteki yahoo-finance2.
- Zaprojektowanie struktury relacyjnej bazy danych oraz implementacja warstwy dostępu do danych (DAO) wykorzystującej transakcje w celu zapewnienia spójności operacji.
- Zaprogramowanie mechaniki otwierania pozycji inwestycyjnych oraz obsługi procesów kupna i sprzedaży aktywów.
- Stworzenie funkcji walidujących i sanityzujących parametry wejściowe przekazywane do metod modyfikujących bazę danych.
- Przygotowanie zestawu testów jednostkowych weryfikujących poprawność działania funkcji zabezpieczających bazę danych przed wstrzykiwaniem kodu SQL.
- Implementacja dedykowanego panelu testowego bazy danych, dostępnego z poziomu ustawień aplikacji.
- Zaprojektowanie ekranu ładowania (loader) działającego w dwóch trybach: uzależnionym od czasu wykonania obiektów Promise oraz opartym na zdefiniowanym czasie wyświetlania.
- Wdrożenie mechanizmu automatycznego odświeżania stanu aplikacji oraz przeładowywania danych po zmianie aktywnego konta użytkownika.
- Implementacja systemu zapisu danych historycznych w lokalnej bazie danych, umożliwiającego korzystanie z aplikacji bez dostępu do sieci.
- Dodanie okna dialogowego informującego o utracie łączności, oferującego przejście do ustawień systemowych, zamknięcie aplikacji lub pracę w trybie offline na danych historycznych.
- Stworzenie interaktywnego wykresu prezentującego dzienne stopy zwrotu (zysk/stratę) w ujęciu tygodniowym, miesięcznym oraz rocznym.
- Implementacja widoku rejestru wykonanych operacji finansowych w ramach ekranu portfela inwestycyjnego.
- Opracowanie dokumentacji struktury bazy danych, studium przypadków (use cases) oraz raportu z cyklu życia aplikacji.

_Kacper Korus:_

- Stworzenie i wdrożenie UI i UX dla aplkiacji webowej z układem desktopowym.
- Utworzenie reguł filtorowania jakości newsów i wiadomości API.
- Opracowanie 21 arytkułów edukacyjnych.
- Stworzenie i implementacja panelu tworzenia, dodawania i przełączania między kontami.
- Przygotowano strukturę pod tworzenie automatyczej dokumentacji TypeDoc.
- Przygotowanie testów jednostkowych dla aplikacji.
- Przygotowanie dokumentu o dynamicznej analizie programu oraz dokumentację architektury aplikacji.
- Wdorżenie webowych okein dialogowych, menu konta i powiadomień.
- Rozbudowa mechniazmów debugowania, logowania i monitoringu API.
- Poprawienie działania wykresów świecowych, nawigacji i zarządzanie danymi.
- Poprawa sktruktury plików i zależności w aplikacji.

_Jakub Strzelczak_:

- Tworzenie dokumentacji kodu i niniejszego pliku readme z opisem funkcjonalności.
- Ustalanie kierunki prac i rozwoju aplikacji.
- Zarządzanie wyglądem aplikacji od (wczesnego początku) do końca.
- Dodanie obsługi powiadomień, wibracji oraz bioaoutoryzacji.
- Utworzenie szkieletu dla ostatecznej wersji aplikacji z podziałem na koknretne panele.
- Stworzenie zarządzania transakcjami na rynku i operacji na portfelach.
- Dodanie obligacji i dywidend, opcji inwestowania short (własne zasady).
- Opracowanie nawigacji między panelami, zabezpieczenie gestów i inne UX.
- Stworzenie panelu ustawień i podpięcie ich funkcjonalności.
- Wprowadzenie dobrych zasad współpracy w github - CI, zasady mergów i bezpieczeństwo gałęzi.
- Przeprowadzenie aktualizacji do Expo w wersji 58.0.
- Bieżące fix'y i łatanie logiki.

## Licencja MIT

The MIT License (MIT)

Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### Autorzy:

/ @worender Wojciech Guziewski - Backend Developer | Code Reviewer | Database Creator | Main Tester  
/ @123kakor56 Kacper Korus - Web Designer | Documentation Creator | Junior Developer  
/ @lefinek Jakub Strzelczak - Project Manager | Main Designer | Main Developer
