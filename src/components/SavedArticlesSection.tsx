/**
 * Sekcja zapisanych artykułów („do przeczytania później”).
 *
 * @module src/components/SavedArticlesSection
 */

import { useRouter } from "expo-router";
import { useState } from "react";
import type { ReadableArticle } from "./NewsArticleModal";
import { useSavedArticles } from "../savedArticles";
import { ArticleList } from "./ArticleList";
import { NewsArticleModal } from "./NewsArticleModal";
import { Section } from "./Section";
import { ShowAllLink } from "./ShowAllLink";

/**
 * Tworzy linię informacji o artykule.
 *
 * @param item Artykuł.
 * @returns Dla artykułu edukacyjnego `"Edukacja · N min czytania"`, dla newsa
 * wydawca i data (np. `"Reuters · 15 sie"`).
 */
const formatMeta = (item: ReadableArticle) => {
  if ("readMinutes" in item) {
    return `Edukacja · ${item.readMinutes} min czytania`;
  }
  const date = new Date(item.publishedAt);
  const dateLabel = Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("pl-PL", { day: "numeric", month: "short" });
  return [item.publisher, dateLabel].filter(Boolean).join(" · ");
};

/**
 * Lista zapisanych artykułów aktywnego konta (pierwsze 4).
 *
 * Dotknięcie artykułu otwiera {@link NewsArticleModal}, w którym można go
 * usunąć z zapisanych. Przy większej liczbie artykułów pod listą pojawia się
 * link „Pokaż wszystkie” prowadzący do kategorii „Zapisane” na ekranie
 * „Nauka”. Gdy lista jest pusta, sekcja nie jest renderowana. Wymaga
 * `SavedArticlesProvider`.
 */
export function SavedArticlesSection() {
  const { articles, isSaved, toggle } = useSavedArticles();
  const router = useRouter();
  const [selected, setSelected] = useState<ReadableArticle | null>(null);

  if (articles.length === 0) {
    return null;
  }

  return (
    <Section label="Zapisane artykuły">
      <ArticleList
        items={articles.slice(0, 4)}
        previewCount={4}
        getMeta={formatMeta}
        onSelect={setSelected}
      />

      {articles.length > 4 && (
        <ShowAllLink
          onPress={() =>
            router.push({ pathname: "/about", params: { category: "saved" } })
          }
        />
      )}

      {selected && (
        <NewsArticleModal
          key={selected.id}
          article={selected}
          saved={isSaved(selected.id)}
          onToggleSaved={toggle}
          onClose={() => setSelected(null)}
        />
      )}
    </Section>
  );
}
