# Dokumentacja aplikacji [nazwa_aplikacji] [logo]

## 1. O aplikacji

Przedmiotem projektu jest stworzenie aplikacji wieloplatformowej, która umożliwia w wygodny sposób wkroczenie do popularnego w ostatnim okresie świata inwestowania. Celem, który przyścieca twórcom, jest stworzenie aplikacji przyjaznej nowemu użytkownikowi i przyszłemu inwestorowi. Auotrzy chcą, aby początkujący użytkownik nie czuł się zagubiony wkraczając w nowe dla siebie obaszary, a jednocześnie zadbano w aplikacji o to, aby również nieco bardziej zaznajomieni ze światem inwestowania użytkownicy znaleźli coś dla siebie oraz byli w stanie spróbować nowych, wcześniej nieznanych sobie technik inwestowania.  
Bardzo ważnym, głównym motywem przewodnim aplikacji są prostota i wygoda jej użytkowania, tak aby użytkownik wkraczająć do świata finansów nie czuł się zagubiony. Osiągnięcie tego założenia jest szczególnie widoczne w nowoczesnym podejściu do tworzenia portfolio - najważniejszego składnika odpowiedzialnego i bezpiecznego inwestowania. Na portfolio składają się oddzielne filary, których udział jest widoczny i wskazuje na właściwą (bądź nie) dywersyfikację inwestowanych środków. O tym rozwiązaniu więcej w [wstawić_odnośnik].  
Dodatkowo istotne podkreślenia jest również to, że działanie na aktualnych i prawdziwych danych rynkowych pozwala użytkownikowi ocenić realnie, czy przyjęta strategia inwestowania byłaby skuteczna po wprowadzeniu jej w życie. Dodatkową wiedzę, która pozwala odpowiednio zdywersyfikować fundusze oraz opracować własną strategię, można zaczerpnąć prosto z aplikacji, korzystając z przygotowanych artykułów edukacyjnych, a także wzbogacać swoją wiedzę, choryzonty i kontekst do podejmowania świadomych i właściwych decyzji za pośrednictwem aktulanych wydarzeń ze świata gospodarczego i finansowego (nie tylko z Polski!).

## 2. Wykorzystane narzędzia

Ważne dla twórców aplikacji była jej wieloplatformowość, aby można było z niej korzystać w sposób wygodny zarówno w przeglądarce i na urządzeniach moblinych. W tym celu zdecydowano się wybrać technologię, która pozwala to osiągnąć w stosunkowo prosty i przystępny sposób, jednocześnie pozwalając na pełną kontrolę nad wyglądem na poszczególnych typach urzadzeń. [odniesienie_do_dokumentacji_typedoc_z_katalogiem_components/src]

### 2.1 React Native z frameworkiem Expo, TypeScript

#### 2.1.1 React Native

Rozwiązaniem, które pozwalało na spełnienie powyższych wymagań projektowych był React Native z frameworkiem Expo. Dzięki temu jeden kod może być natywnie tłumaczony na rozwiązania konkretnych platform: Android, iOS oraz przeglądarki.  
React Native jest bazą, która stworzyła tę aplikację. Za jego pomocą została zaimplementowana logika biznesowa użytkownika oraz stworzono w pełni responsywny interfejs użytkownika specjalnie dostosowany oddzielnie dla użytkowników przeglądarkowych oraz korzystających z urządzeń mobilnych.  
W projekcie wykrzystano charakterystyczne rozwiązania React Native, takie jak budowanie reużywalnych, customowych komponentów czy wbudowaną obłsugę nawigacji opartej na historii wykonywanych operacji AppStack. Wykorzytano także możliwości Reacta do korzystania z natywnych modułów i komponentów charakterystycznych dla danej platformy między innymi wykorzystanie modułu dostępu do logowania biometrycznego czy dostęp do zasobów urządzenia.

#### 2.1.2 Framework Expo

Dużą wartość dodaną do React Native wniósł framework Expo wraz z dedykowanym zestawem narzedzi. Za jego sprawą proces twrzorzenia, testowania, modyfikowania i weryfikowania usterek kodu i programu przebiegał sprawniej i prościej. Za jego pomocą mieliśmy dostęp do bardzo szerokiej gammy bilbiotek, których dużo w tym projekcie wykorzystano (wspomniany dostęp do zasób urządzenia takich jak pliki czy apart, a także logowanie za pomocą komponentów biometrycznych).  
Nieocenioną pomoc w trakcie tworzenia i testowania funkcjonalności aplikacji zapewniło narzędzie Expo Go, które w prosty sposób pozwala na budowanie i otwieranie aplikacji w stanie developerskim na dowolnej platformie i kompatybilnym urządzenia wraz z wykorzystywaniem wbuodwanych w te platformy rozwiązań i modułów dla przykładu charakterystycznych dla Apple i Androida rozwiązań podobnych, a jednoczeście różnych o czym przekonliśmy się w trakcie prac nad projektem, o czym więcej tutaj [odniesienie_do_punkt_z_przygodami].

#### 2.1.3 TypeScript

TypeScript jest pochodną języka JavaScript, którego rozszerza o dodatkowe funkcjonalności szczególnie wykrzystywane w trakcie tworzenia projektu, jak określanie typów danych wejściowych i wyjściowych czy definiowanie parametrów funkcji i określanie wartości zwracanych przed struktury obiektów.  
TypeScript posłużył nie tylko, jak główny język programowania tworzący logikę binzesową i frontend aplikacji (pliki z rozszerzeniami .tsx), ale takze odegrał istotną rolę w tworzeniu, modyfikacji i operacjach na bazie danych, kontroli zachowania aplikacji, czy weryfikacji poprawności wprowadzanych danych i pól formualrzów. Wbudowane w TypeScript funkcjonalności ułatwiły zdecydowanie tworzenie testów jednostkowych oraz weryfikację poprawności ich wykonania.  
Kod utworzony w TypeScirpt jest łatwiejszy w analizie, pozwolił popełnić mniej błędow w trakcie tworzenia oraz umożliwił ich szybkie wykrycie i poprawę w wyniku łatwości pisania i weryfikowania poprawności dziąłania programu za pomocą testów jednostkowych.

W rezultatcie wszystkie powyższe rozwiązania technicze w pełni ze sobą współpracują i uzupełniają się, aby utworzyć program kompelnty, dedykowany dla konkretnej platformy oraz bezpieczny dla użytkownika. Dla programisty ułatwieniem są: upszczenie procesu twórczego, możliwość tworzenia apliacji wieloplatformowej za wkładając wysiłek w jeden projekt, łatwość testowania i koserwacji kodu.

### 2.2 Yahoo-Finance2

Yahoo-Finance2 to biblioteka, która jest sercem całej aplikacji. Biblioteka zarządza sesją yahoo i wykorzystuje endpointy udostępnione przez Yahoo w sieci, a niedostępne dane scrapuje z Yahoo Finance za pomocą curl. My, jako klienci bilbioteki musimy uwierzytelnić dostęp do endpointu, a następnie możliwe jest odpytywanie API za pomocą utworzonych zapytań. Obsługę lokalną zapewnia [backend/server.js] z kolei kliencje odpytywanie i pobieranie wymaganych danych z api definiowane jest przez dwa pliki: [/src/api/marketService.ts] odpowiadający za dane rynkowe na temat instrumentów finansowych oraz [/src/api/newsService.ts], który skupia się na pobieraniu i weryfikacji zamieszczanych w serwisie Yahoo Finance artukułów giełdowych, gospodarczych i nierzadko politycznych, które kształtują rzeczywistość rynkową.
Udostępniane przez API dane są w jak najlepszym sensie aktulane na ile pozwala endpoint (dane są opóźnione w różnych interwałach względem rzeczywistych danych giełdowych). Na potrzby edukacyjne aplikacji są one wystarczające i pozwalają wytworzyć wrażenie aktualności i nieprzywidywalności zachowań rynkowych.  
Ważnym punktem tego API jest również korzytanie z dynamicznych danych, które także udostępniane są poprzez endpoint. Z pomocą tego mechanizmu aplikacja jest w stanie korzystać z artykułów udostępnianych w serwise Yahoo Finance (o czym użytkownik jest informowany), które na bieżąco mogą tłumaczyć sentymenty i zachowania rynku, a także generować dynamiczne trendy, które również wynikają z wydarzeń giełdowych i gospodarczych a mogłby umknać twórcom aplikacji, gdyby samodzielnie chcieli zapewnić dostęp do aktualnych a ważnych wydarzeń o zasięgu lokalnym i globalnym, które decydują o ruchach inwestorów i wzrostowi/spadowki poszczególnych instrumentów rynkowych.

### 2.3 SQLite3

SQLite w wersji trzeciej jest lekką i szybką odsłoną bazy danych SQL. Jej niebagatelną i ważną dla twóróców programu cechą charakterystyczną jest to, że pozwala ona na trwałe przechowywanie danych na urzadzeniu bez konieczności tworzenia oddzielnego serwera bazodanowego. Jest to również wyjątkowe rozwiązanie w konteksie tego projektu, ponieważ jest ono natywnie obsługiwane przez urządzenia mobilne (zarówno Andorid, jak i iOS) oraz po pewnych modyfikacjach również na przeglądarkach w wersji webowej aplikacji.  
Samo narzędzie udostępnia programistom wiele istotnych ze względów bezpieczeństwa funkcjonalności pełnoprawnej wersji bazy danych SQL, między innymi wykorzystywane w tym projekcie w sposób szczególny proceduralne wersje zapytań odporne na sql injection czy transakcje. W łatwy sposób pozwala również na obłsugę błędów i wyjatków oraz posiada składnie bardzo podobno do mySQL, z którm zaznajomieni są twórcy aplikacji.  
Narzędzie to umożliwiło autorom na poczynienie pewnych uproszczeń w założeniach programu oraz ominąć pewne problemy, które wynikały z korzystania z danych od innych dostawców (Yahoo-Finance2). Więcej o bazie danych w [tutaj_odnośnik_do_bazy_danych].

### 2.4 Wagmi-Charts

Ważną częścią apliacji nastawionej na analizę danych giełodwych są wykresy. Z tego powodu autorzy aplikacji zdecydowali się wykorzystać gotową biliotekę dla React Native od coinjar na licencji MIT.  
Biblioteka dostarcza podstawowo dwa rodzaje wykresów, które oddzilnie renderowane są przez wątek w React UI. Pozwala to na płynny proces ich budowania oraz następnego analizwowania przez użytkownika za pomocą wybranych przez programistę narzędzi. Szczególnie wykorzystywany w projekcie jest wykres świecowy tak charakterystyczny dla aplikacji związanych z giełdą, ponieważ w wygodny sposób prezentuje wiele różnych, ale również istotnych danych.
Samo narzędzie jest bardzo intuicyjne i proste w użyciu, a autor biblioteki zadbał o wyjątkowo dobrze napisaną instrukcję i dokumentację, przez co implenetacja i personaliacja wykresów nie sprawiała zbyt wielu problemów [można_się_odnieść_do_problemu_z_renderowaniem_wagmi_na_web].

### 2.5 ESLint

ESLint jest opensourcowym linterem do statycznej analizy oprogramowania, którego wkład w projekt jest nieoceniony. Ten linter, dedykowany dla języków JavaScript i jemu pochodnych, na bieżąco jest w stanie wychwycić błędy, wskazać ich dokładną lokalizację i nierzadko również zaproponować rozwiązanie problemu. Jest łatwny w konfiguracji i w pełni presonalizowalny [plik_eslint.config.js].  
Zasada (domyślnego) ESLint jest prosta - program przed uruchomieniem jest dzielony przez linter na węzły drzewa składniowego AST. Kolejnym wezłom mogą być zmienne, warunki czy funkcje. Następnie na tak przygotowanym drzewie uruchamiane są zdefiniowane reguły sprawdzające (które można łatwo edytować i wprowadzać własne). Jeśli któryś węzeł łamie określone reguły taka informacja jest przekazywana do programisty jako bład lub jako ostrzeżenie. Niesamowicie wygodną i przydatną funkcjonalnością tego narzędzia jest jego lekkość i szybkość oraz możliwość wpięcia do łańcucha CI/CD zaimplementowanego w repozytorium github, dzięki czemu proces weryfikacji poprawności kodu jest dokonywany automatycznie, na czystej maszynie, nieobarczonej ustawieniami i regułami profilu programisty w jego środowisku deweloperskim.

### 2.6 Testy jednostkowe Jest

Jest jest otwartoźródłowym frameworkiem do testów jednostkowych dla JavaScript (i pochodnych) o dużej liczbie możliwości i narzędzi. Powstał w ramach korporacji Meta a obecnie rozwijany jest przez fundajcę OpenJS. Jego główną siłą jest prostota i skuteczność działania na domyślnych ustawieniach oraz kompatybilność nie tylko z językiem JavaScript ale także bibliotekami i frameworkami dedykowanymi dla JS, jak na przykład wykorzystany w projekcie React Native.  
W aplikacji framework Jest służy przede wszystkim do pokrycia testami jednostowkymi kodu rodzaju backend oraz większości funkcjonalności w ramach frontendu niniejszej aplikacji. Tworzone testy weryfikują logikę biznesową funkcji i modułów na podstawie porównań z oczekiwanymi przez programistów wynikami dla poszczególnych jednostek. W początkowej fazie tworzenia projektu był szczególnie przydatny z racji na możliwość dodawania do jego reguł danych mockowych (nierzeczywistych).  
Interesującą ze względu na tesotwanie oprogramowania wydawać się moża funckja, która umożliwia określenie pokrycia kodu testami jednostkowymi. W przypadku naszego projektu jest to [podać_wartość CodeCoverage na koniec projektu].

### 2.7 Skaner bezpieczeństwa Trivy [/.github/workflows/ci.yml]

Ze względu na korzystanie z wielu różnych bilbiotek, o których wspomianio wyżej, a także wielu, które wymagane są do poprawengo działania frameworków (a o których istnieniu nawet twórcy nie są w pełni świadomi), istotnym wydawało się wykrzystanie narzędzia, które podłaczone do pipeline CI/CD pozwoli na weryfikowanie na bieżąco bezpieczeństwa aplikacji i wykorzystywanych w projekcie bibliotek, a szczególnie identyfikacji znanych podatności CVE oraz niebezpiecznych podatności programu.  
W przypadku tej aplikacji narzędzie Trivy włączone zostało do pipeline CI/CD na repozytorium na GitHubie i wykonuje regularne weryfikowanie następujących obszarów w ramach plików repozytorium: wykrywanie błędnej konfiguracji, wykrywanie podatności w zależnościach i bibliotekach oraz potencjalnie ujawnionych sekretów. Z punktu widzenia tworzenia niniejszej aplikacji szczególnie ważne wydaje się regularne skanowanie bibliotek i ukrytych w nich podatnościach z powodu ich intensywnego wykorzystywania.  
Ustawienia narzędzia Trivy definiują jego wysoką czułość na wykrywanie wszelkich luk, nie tylko tych określoncyh w CVE priorytetem HIGH, ale również tych najmniejszych, których niebezpieczeństwo istnienia jest nieduże dla aplikacji i przechowywanych przez nią danych. Obecnie narzędzie infromuje programistę o występowaniu podatności, jednak nie blokuje to możliwości procesowania pull requesta oraz merga na główny branch aplikacji [master]. Dodatkowo skaner został skonfigurowany tak, że generuje pełny SBOM z wszystkich wykorzystanych w projekcie zależności i bibliotek. [link_do_sbom_z_trivy].

### 2.8 TypeDoc [pełna_dokumentacja] [tyoedoc.json]

TypeDoc jest narzędziem do automatycznego generowania dokumentacji kodu źródłowego aplikacji na podstawie struktukry plików oraz rozbudowanych komentarzy kodu, napisanych przez programistę; dedykowane językowi programowania TypeScirpt.  
TypeDoc analizuje komentarze zawrte nad modułami, funkcjami, stałymi czy interfejsami, łączy zawarte w nich deklaracje i powiązania ze strukturą logiczną programu i wynik łaczy w postaci serii powiązanych plików HTML, zgodnie ze standardem JSDoc, dzięki czemu możliwe jest zawieranie i prezentacji nie tylko opisu danego fragemtnu kodu, ale także przyjmowanych parametrów, oczekiwanego zwracanego wyniku czy przykładów.  
Warto zwrócić uwagę, że w porównaniu do innych narzędzi tego rodzaju, dedykowanych innym językom programowania, to narzędzie nie ma funkcjonalności automatycznego generowania pełnego opisu logiki biznesowej aplikacji - opiera sie w tym względzie na komentarzach technicznych programistów oraz analizy powiazań miedzy plikami w strukturze programu. Niemniej wykorzystanie tego narzędzia w projekcie umożliwia łatwiejsze zrozumienie kodu przez innych programistów pracujących obecnie, ale także w przyszłości nad rozwojem niniejszej aplikacji.

### 2.9 Wykorzystanie LLM

W trakcie tworzenia aplikacji wykorzystano różne rodzaje narzędzi sztucznej intelignecji nie tylko w celu tworzenia kodu. Znaczną rolę w procesie tworzenia aplikacji odegrała sztuczna inteligencja w zakresie poznawania możliwych rozwiązań napotkanych problemów, ich głębszej analizy i źródła ich występowania, a także analizy otrzymywanych błędów z ESLint czy Expo.  
Ważną rolę AI odegrała również w przypadku wcielania w życie wizji designu aplikacji, przez co proces twórczy mógł być popchany szybką realizacją oczekiwanej (albo i nie) wizji programisty. Narzędzia sztucznej inteligencji pomogły również w poznawaniu nowych narzędzi i nienzancyh dotąd rozwiaząń, pomoc w ich implementacji w kodzie, a także wyjaśnianiu działania poszczególnych funkcji bilbiotek i frameworków.  
Zdecydowanie największą rolę w projekcie AI odegrałao w ramach przygotowania technicznego opisania kodu w postaci komentarzy i przykładów, dzięki czemu projek tworzony przez zespół posidada jednolitą i konsekwentną strukturę dokumentacji technicznej oraz testów jednostkowych.

## 3. Opis funkcjonalności aplikacji

Celem przyświecającym stworzeniu niniejszej aplikacji było stworzenie darmowego i wygodnego narzędzia sprzyjającemu nauce inwestowania od podstaw dla inwestorów w każdym zakresie zaawansowania. Z tego powodu udostępnione w aplikacji spektrum funkcjonalności jest szerokie i niemal odpowiada komercyjnym konkurentom (co było celowym zabiegiem). [o_tym_więcej_w_4.]. Przyjętą metodą opisu funkcjonlnośći jest zaprezentowanie głównych funkcjonalności w obrębie wydzielonych paneli aplikacji.

### 3.1 Uruchamianie

Uruchomienie aplikacji [nazwa_aplikacji] pozawala na zalogowanie się na wcześniej zapamiętane konto, jeśli takie już było dodane. Przy nieistniejącym koncie odbywa się automatyczne logowanie na czyste konto domyślne z podstawowymi ustawieniami i generycznej nazwie.  
Dostęp do każdego konta może być zabezpieczony hasłem oraz również od preferencji użytkownika także autoryzacją biometryczną możliwą za sprawą wykrzystnia React Native.

### 3.2 Strona główna

Po zalogowaniu do aplikacji użytkownik przekierowany jest na stronę główną. Wita go tam panel Pulpitu, który w zbiorczy sposób daje inwestorowi dostep do najważniejszych inforamcji na temat jego konta, portfela inwestycyjnego i innych.  
Na samej górze użytkownik ma bezpośredni dostęp do panelu wyszukiwania interesujących go instrumentów rynkowych (lupa w lewym górnym rogu). Po przeciwnej stronie headera znajduje się skrócony dostęp do inforamcji na temat akutalnie zalogowanego użytkownika - znajduje się tutaj szybki dostęp do zmiany konta i wylogowania oraz bezpośrednie przeniesienie do ustwień konta w zakładce Ustawienia.  
Poniżej występują (lub nie) kolejne moduły zbiorcze:

1. Sekcja portfel - zawiera ogólny wykres przedstawiający bilans głównego portfela konta. Zmiana podglądu bilansu innego portfela w ramach tego samego konta odbywa się za pomocą podwójego klikniecia (lub pojedynczego na web) w komponent z wykresem.
2. Sekcja obserwowane - tutaj znajdują się skrócone opisy dla instrumentów najcześciej wyszukiwanych przez użytkownika (to decyduje o kolejności ich występowania). Dla każdego zaobserwowanego instrumentu pokazują się informacje - jeśli inwestor posiada dany instrument swoim portfelu prócz danych ogólnych na temat aktualnej ceny instrumentu jest również zawarta informacja o zysku bądź stracie wyrażone zarówno w procentach, jak i wartościach nominalnych dla instrumentu (danej walucie). Dla nowego konta, dla którego użytkownik nie zaobserwował jeszcze żadnego instrumentu finansowego pojawiają się w tej sekcji domyślne, predefiniowane instrumenty (nie są automatycznie dodane do obserwowanych).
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
- Pod wykresem znajdują się informacje pomagające podjąć decyzję inwestorską w ramach danego intrumentu giełdowego:

### 3.4 Portfolio

### 3.5 O inwestowaniu

### 3.6 Ustawienia

### 3.7 Inne

## 4. Ograniczenia i świadome decyzje projektowe

## 5. Dynamiczna analiza oprogramowania

## 6. Napotkane problemy - studium przypadku

## 7. Podsumowanie

### 7.1 O projekcie

### 7.2 Nauka

### 7.3 Wkład w projekt

## Licencja MIT

### Autorzy:

/ @worender Wojciech Guziewski - Backend Developer | Code Reviewer | Database Creator | Main Tester  
/ @123kakor56 Kacper Korus - Web Designer | Documentation Creator | Junior Developer  
/ @lefinek Jakub Strzelczak - Project Manager | Main Designer | Main Developer
