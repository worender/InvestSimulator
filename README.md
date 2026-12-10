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

W trakcie tworzenia aplikacji wykorzystano różne rodzaje narzędzi sztucznej intelignecji nie tylko w celu tworzenia kodu. Znaczną rolę w procesie tworzenia aplikacji odegrała sztuczna inteligencja w zakresie poznawania możliwych rozwiązań napotkanych problemów, ich głębszej analizy i źródeł występowania, a także analizy otrzymywanych błędów z ESLint czy Expo.  
Ważną rolę AI odegrała również w przypadku wcielania w życie wizji designu aplikacji, przez co proces twórczy mógł być popchany szybką realizacją oczekiwanej (albo i nie) wizji programisty. Narzędzia sztucznej inteligencji pomogły również w poznawaniu nowych narzędzi i nienzancyh dotąd rozwiaząń, pomoc w ich implementacji w kodzie, a także wyjaśnianiu działania poszczególnych funkcji bilbiotek i frameworków.  
Zdecydowanie największą rolę w projekcie AI odegrałao w ramach przygotowania technicznego opisania kodu w postaci komentarzy i przykładów, dzięki czemu projek tworzony przez zespół posidada jednolitą i konsekwentną strukturę dokumentacji technicznej oraz testów jednostkowych.  
W procesie tworzenia aplikacji wykorzystanie AI odegrało również istotną rolę w zakresie tworzenia i poprawnia kodu zarówno w TypeScript, jak i JavaScript i inne.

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
- Pod wykresem znajdują się informacje pomagające podjąć decyzję inwestorską w ramach danego intrumentu giełdowego: obecna wartość akcji jednostkowej wybranego instrumnetu w określonej walucie [patrz_ustawienia], liczba posiadanych akcji danego aktywa oraz liczbę wolnych środków w ramach aktualnie wybranego portfela inwestorskiego.
- Z tej pozycji istnieje możliwość dokonania zleceń sprzedaży lub zakupy akcji: sprzedaż lub zakup są obarczone spread'em stąd różnica ceny, wartość na przyciskach umożliwiających dokonanie zleceń odpowiada kwocie, jak zostanie pobrana w celu realizacji złożonego zlecenia (lub jeśli użytkownik uważa za potrzebne odpowiednią tolerancję dla tej wartości w razie wahań rynkowych - o czym w dalszej części); zlecenia można dokonywać zaórwno za kwotę, jak i za ilość aktywa z tolerancją do części setnych akcji (istnieje możliwość dokonywania akcji cząstkowych)
- poniżej znajduje się krótka informacja dotycząca danego instrumentu finansowego wraz z termometrem, pozwalającym w prosty sposób ocenić poziom ryzyka zakupu danego instrumentu rynkowego w skali od poziomu niskiego ryzyka do bardzo wysokiego.

2. Zakładka szczegółowych informacji

   Inwestor ma również bezpośredni dostęp do danych technicznych i historycznych dotyczących danego instrumentu finansowego w zakładce szczegółów rynkowych. Każda kategoria aktywa posiada swój szablon, w ramach którego udzielane są ważne i dokładne dane rynkowe na temat wybranego aktywa.  
   Zakładka ta podzielona jest na kilka sekcji tematycznych, które mogą pomóc inwestorowi podjąć świadomoą decyzję zakupową w poszerzonych kontekście rynkowym: podstawowe dane rynkowe, wskaźniki wyceny, historyczne wypłaty zysków (dywidendy), wycena i akcje w obiegu, historyczne wynki giełdowe firmy oraz ewentulane dane dodatkowe udostępnione przez API. Poszczególne inne kategorie aktywów posiadają nieco mniej lub zmodyfikowane dane w ramch wymienionych sekcji.

3. Instrumenty podlegające handlowi

   W ramach korzystania z aplikacji użytkownik może wybierać z nieprzebranej liczby instrumentów finansowych, które zostały podzielone na wybrane kategorie aktywów ze względu na wyróżniający je charakter i poziom ryzyka a także możliwy odmienny sposób handlowania nimi:

- Akcje - możliwe są do zakupu od ręki wyłącznie w czasie otawrcia danego rynku giełdowego, o czym informowany jest inwestor przed oraz tuż przed dokonaniem zlecenia. W innych pozostałych momentach możliwe jest złożenie zlecenia dokonania zakupu bądź sprzedaży z szacowanymi kosztami zakupy lub wartością zysku na podstawie aktualnego kurus instrumunetu. W celu zapewnienia większej niezawodności tego procesu stworzono dwa rozwiązania: wstecznego kupowania po danych historycznych oraz kapitał rezerwowy. Poniższe rozwiązania dotyczą również innych kwalifukujących się kategorii instrumentów.
  - wsteczne kupowanie po danych historycznych - wykonanie zlecenia zachodzi wyłącznie, jeśli użytkownik korzysta z aplikacji, dlatego złożenie zlecenia niekoniecznie może onzaczać jego przeprocesowanie. Aplikacja weryfikuje, kiedy może przeprocesować daną transkację oznaczoną jako oczekującą na realizację w ramach ograniczeń rynkowych. W ten sposób zlecenie może zostać wykonane w innym terminie, tak jak wydarzyłoby się to w aplikacjach komercyjnych ze zleceniami maklerskimi na serwerze.
  - kapitał rezerwowy - ułatwia przeprowadzenie wstecznego kupowania. Dzięki niemu możliwe wahania giełdowe w różnych momentach otwarcia bądź zamknięcia rynku mogą zostać stolerowane w ramach przyjetego przez inwestora marginesu w widełkach plus oraz minus od wartości zlecenia w momencie jego rzeczywistego składania (a nie wykonania).
- Kryptowaluty - różnią się od pozostałych instrumentów tym, że ich rynek jest otwarty ciągle i możliwość dokonywania zleceń na nich jest natychmiastowa. Jest to też inna kategoria aktywów, która pozwala na wykonywanie metody inwestowania określanej mianem shorta oraz wybrania dźwigni finansowej dla danego zlecenia w zakresie od 1x do 5x. Dzięki czemu zarówno początkujący, jak i bardziej doświadczeni inwestorzy będą w stanie realizować swoją wizję inwestowania i uczyć się nowych metod. W związku z tym zaimplementowany został system automatycznej likwiacji pozycji shorta przy osiągnięciu połowy wartości depozytu dźwigniowego pobieranego przy składaniu zlecenia. Kryptowaluty należą do koategorii najbardziej ryzykownych instrumentów giełdowych.
- Kontrakty CFD - są istotną częścią świata inwestowania. Opierają się na mechanizmie spekulacji i można uznać specyfikę inwestowania w nie za podobną, jak w przypadku krytpowalut (ponieważ handelowi kontraktami CFD podlegają waluty na giełdzie FOREX). Z tego powodu tutaj również występują opisane wyżej mechanizmy short-buy oraz automatycznej likwidacji i dźwigni finansowej. Ich zakup możliwy jest wyłącznie w okresie otwarcia nowojorskiej giełdy FOREX, a w związku z ich mniejszą niezależnością od losowych czynników i nieco większą przewidywalnością rynkową niż kryptowaluty można je uznać za nieznacznie bezpieczniejszą opcję niż opisane wyżej kryptowaluty.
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
W celu zapewnienia elastyczności oraz możliwości testowania różnego rodzaju podejść inwestowania w ramach jedengo konta dodano możliwość dodania do pięciu portfeli. Każdy z nich musi posiadać wybraną dominującą walutę, co wpływa na wcześniej wspomniany mechanizm przewalutowania w związku z różnicami walut między walutą portfelu a walutą kupowanego instrumentu. Dzięki temu inwestor może stworzyć portfel dedykowany inwestowaniu w konkretny rynek i nie tracić na przewalutowaniach za każdym razem przy wykonywaniu transkacji. Do zmiany między portfelami służy przycisk w lewym górnym rogu panelu Portfolio.  
Po drugiej stronie headera znajdują się przyciski pozwalające wykonywanie akcji dodawania kolejnych portfeli w ramach akutalnie zalogowane użytkownika oraz wykonywania operacji na aktualnym portfelu, które wykonywane są natychmiastowo:

1. Wpłata - jeśli zostanie dokonana w walucie portfela nie jest pobierana dodatkowa opłata za przewalutowanie, o której wspomniano wcześniej, a która wynosi 1,44%.
2. Wypłata - tutaj również jest ukryty mechanizm przewalutowania. A wartość wypłaty jest ograniczona do ilości funduszy w portfelu.
3. Transfer - umożlwia przelanie funduszy z jednego portfela do drugiego. Konieczne do zrozumienia są następujące rzeczy:
   - transfer jest możliwy tylko przy liczbie co najmniej dwóch portfeli w ramach danego konta,
   - nie można wykonać transferu między portfelami w ramach różnych kont w tej aplikacji,
   - portfelem źródłowym jest ten, na którym została zapoczątkowana operacja transferu, a portfel docelowy jest wskazywny przez użytkownika,
   - istotną rolę odgrywa waluta portfeli, jeśli nie jest ona zgodna podlega ona przewalutowaniu zgodnie z obecnym kursem oraz potrąceniem 1,44% wartości za wykonanie operacji.

W główym oknie panelu znajduje się sekcja z wizualizacją bilansu dla portfela łącznie. Jest tu określona kwota, która obecnie pracuje na giełdzie, kwota środków wolnych gotowych do handlu oraz ogólna wartość portfela wraz z zyskiem/stratą w wartości bezwzględnej oraz w procentowej wartości względnej.  
Poniżej, w sekcji filarów, dokonano rozbicia zbiorczego wyniku na zmienne składowe. W ramach każdego portfelu można aktywować do 5 różnych filarów, które odpowiadają kategorią aktywyów, które opisano w [3.3.3]. Każdy z filarów posiada własne wartości zysku/straty oraz wartość zainwestowanych w daną kategorię środków. Za sprawą takiego podziału użytkownik aplikacji jest w stanie łatwo zarządzać ryzkiem swojej strategii inwestowania oraz nadawć jej określone kierunki rozwoju.

#### Filar

Kazdy portfel podzielony został na pięć różnych kategorii składowych, które odróżniają się od innych charakterem handlowania oraz poziomem ryzyka inwestycji.  
Filar można nazwać mniejszą wersją portoflio, ponieważ każdy z nich posiada własny bilans oraz określenie wartości zysku bądź straty. Ważną informajcą jest to, że nie ma możliwości zakupu konkretnego aktywa bez posiadania właściwego dla niego filaru w portfelu. O braku właściwego filaru użytkownik informowany jest przy próbie dokonania zlecenia konkretnego instrumentu. Istnieje również możliwość samodzielnego aktywowania nowych filarów w ramach danego portfela. Nie jest przewidziana możliwość dezaktywowania części składowych portfeli, natomiast nie ma przeciwskazań do nieinwestowanie w konkretną kategorię aktywów - wówczas bilans filaru będzie wynosił zero i nie będzie miał wkładu w wartość portfela.  
Filar posiada również szczegółowe dane. W szczegółach filarów użytkownikowi prezentowany jest dokładny skład intrumentów wchodzących w filar. Dla każdego aktywa podane są następujace dane: liczba kupionych akcji danego aktywa wraz z datą wykonania zlecenia, wartością wykonanego zlecenia oraz zyskiem bądź stratą. Jeśli dany instrument posiada wiele aktywnych, wykonanych zleceń kupna, wówczas prezentowany jest zbiorczy (średni) zysk oraz wartość zakupy. Istnieje możliwość rozwinięcia listy i poznania szczegółów wszystkich dokonanych zakupów z szczegółami dla konkretnego ze zleceń. Wybranie znaku plus pozwala bezpośrednio przenieść użytkownika do szczegółów intrumentu, jak opisano w [3.3.1].

### 3.5 O inwestowaniu

Panel "O inwestowaniu" jest poniekąd kwintesencją edukacyjnego merutium projektu aplikacji. Głównym celem utworzenia tego panelu było zawarcie dla użytkownika podstawowego komendium wiedzy, które ułatwi mu poruszanie się w świecie inwestowania, poznawania nowych strategii inwestowania oraz warunków kształtujących zachowania rynkowe i instrumentów giełdowych.  
Artykuły zawarte w tym panelu podzielono na trzy różne kategorie tematyczne, których wkład w merytorykę aplikacji jest istotny:

1. Artykuły edukacyjne są stworzone przez twórców aplikacji. Ich główny cel to zapoznanie (przede wszystkim początkującego inwestora) z podstawowymi zagadnieniami rynkowymi oraz terminami charakteryzującymi inwestowanie. Z tego powodu w tej kategorii poruszono i wyjaśniono w przystępny sposób między innymi: czym są kryptowaluty, podatki związane z inwestowaniem oraz opisano niektóre strategie inwestowania. Dodatkowo, aby poszerzyć horyzonty oraz zaprezentować inwestorowi inny kontekst zdecydowano się dodać artykuły, ktróre opisują życiorysy najbardziej rozpoznawalnych inwestorów w historii między innymi Warrena Buffeta.  
   Dla każdego artukułu zamieszczono źródła, które posłużyły do stworzenia przystępnej wersji tekstu, jeśli użytkownik czułby niedosyt i chciałby pogłębić wiedzę, bądź odnieść się bezpośrednio do źródła.
2. Artykuły newsowe ze świata pobierane z API są aktualizowane na bieżąco i zawierają najważniejsze oraz najświeższe informacje, które bezpośrednio oraz pośrednio kształtują sentymenty inwestorów na rynkach krajowych i światowych. Warto obserwować najnowsze wydarzenia dotyczące zagadnień gospodarczych, ponieważ poza nadaniem dodatkowego kontekstu i poszerzenia wiedzy inwestorskiej pozwalają na przewidywanie pewnych zachowań rynkowych tuż przed ich wystąpieniem (mogą kształtować decyzję inwestorskie użytkownika). Dla każdego newsu istnieje bezpośredni link do pełnego artykułu.
3. Artykuły newsowe dotyczące tylko Polski autorzy uznali za ważne. Te artykuły również pobierane są z API Yahoo po wcześniejszym przefiltrowaniu przez skrypt [newsQuality.js] oraz [newsService.ts]. Znajomość wydarzeń dotyczących naszego kraju pozwala nie tylko na analizowanie sentymentów dotyczących spółek giełdowych znajdujących się na Giełdzie Papierów Wartościowych w Warszawie, ale co również może być istotne pozwalają szerzeć spojrzeć na kurs międzywalutowy i dostrzegać problemy wynikające nie tylko z wahań rynkowych dla konkretnych instrumentów, ale także mechanizm naczyń powiązanych dotyczący giełdy i wartości waluty (szczególnie dla niezależnych walut, jakim jest Polski Złoty).

Artykuły pobierane z API Yahoo-Finance2 są na bieżąco odświeżane i codziennie aktualne.  
Arykuły edukacyjne dotyczące zagdanień rynkowych i ogólnie pojętego inwestowania są niezmienne oraz zalecane do zapoznania się jeszcze przed rozpoczęciem inwestowania.  
Wszystkie arykuły edukacyjne można dodawać do zakładki przeczytania na później. Oznaczone w ten sposób artykuły otrzymują czwartą dodatkową kategorię w tym panelu, a także skrót do ich zawartości pojawia się w głównym panelu aplikacji i sekcji zapisanych artykułów [3.2.3]. Ważne jest to, że newsy pobierane z API nie są przechoywane lokalnie na urządzeniu - nie można dodać ich do przeczytania na później, a ich zawartość staje się niedostępna dla użytkownika, jeśli ich treść zostanie usunięta z pamięci podręcznej aplikacji. Odświeżenie newsów z API może zatem spowodwać utratę możliwości zapoznania się z najstarszymi wiadomościami giełodwymi, dotyczącymi kraju bądź globalnie całego świata.

### 3.6 Ustawienia

### 3.7 Inne

#### Filrtowanie newsów

#### Przechowywanie historycznych danych giełdowych

## 4. Ograniczenia i świadome decyzje projektowe

### 4.1 Powiadomienia (push)

### 4.2 Aplikacja standalone na urządzenia mobilne

### 4.3 Dokładność i aktualność danych giełdowych

### 4.4 Operacje giełdowe

## 5. Dynamiczna analiza oprogramowania

## 6. Napotkane problemy - studium przypadku

## 7. Podsumowanie

### 7.1 O projekcie

### 7.2 Nauka

### 7.3 Wkład w projekt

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
