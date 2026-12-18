import React, { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { LogoRowItem, LogoRowNode } from "../../lang/types";
import { clamp, enterStyleToCss, getEnterStyle } from "../core/physics";
import { resolveAssetSrc, useSceneTime } from "./context";
import { resolveIconComponent } from "./Icon";

function toLogoSizeCss(size: number): string {
  const cq = size > 16 ? size / 10.8 : size;
  return `clamp(16px, ${clamp(cq, 2.2, 16).toFixed(3)}cqmin, 160px)`;
}

function toLogoGapCss(gap: number): string {
  const cq = gap > 12 ? gap / 10.8 : gap;
  return `clamp(4px, ${clamp(cq, 0.4, 8).toFixed(3)}cqmin, 72px)`;
}

const LogoItemTile: React.FC<{
  item: LogoRowItem;
  index: number;
  node: LogoRowNode;
  effectiveDelay: number;
  localT: number;
  assets: Record<string, string>;
}> = ({ item, index, node, effectiveDelay, localT, assets }) => {
  const resolvedSrc =
    resolveAssetSrc(assets, {
      src: item.src,
      assetId: item.assetId,
      query: item.name,
    }) ??
    (item.name ? resolveAssetSrc(assets, { src: `asset://${item.name}` }) : undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const itemDelay = effectiveDelay + index * node.stagger;
  const itemEnter = enterStyleToCss(
    getEnterStyle(
      node.enter === "none" ? "spring-up" : node.enter,
      localT,
      itemDelay,
      Math.min(node.duration, 0.42)
    )
  );

  const logoSize = toLogoSizeCss(node.size);
  const isMono = node.rowStyle === "monochrome";
  const isPill = node.rowStyle === "pill";
  const IconComp = !resolvedSrc && item.name ? resolveIconComponent(item.name) : null;
  const showFallback = (!resolvedSrc && !IconComp) || (Boolean(resolvedSrc) && failed);

  const rawSourceName = item.name ?? item.src ?? "";
  const monogram =
    (item.label?.trim() || rawSourceName.replace(/^asset:\/\//, "").split("/").pop() || "L")
      .slice(0, 2)
      .toUpperCase();

  const itemStyle: CSSProperties = isPill
    ? {
        display: "inline-flex",
        alignItems: "center",
        gap: "0.9cqmin",
        padding: "0.75cqmin 1.5cqmin",
        borderRadius: "var(--kx-radius-pill)",
        backgroundColor: "var(--kx-surface)",
        border: "1px solid var(--kx-surface-border)",
        ...itemEnter,
      }
    : {
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.55cqmin",
        ...itemEnter,
      };

  const imgBoxSize = isPill
    ? `calc(${logoSize} * 0.65)`
    : logoSize;

  return (
    <div
      data-logo-item={index}
      data-logo-style={node.rowStyle}
      style={itemStyle}
    >
      {showFallback ? (
        <div
          aria-label={item.label ?? item.name ?? item.src ?? "Logo"}
          style={{
            width: imgBoxSize,
            height: imgBoxSize,
            borderRadius: item.rounded ? "9999px" : "0.9cqmin",
            backgroundColor: "var(--kx-surface)",
            border: "1px solid var(--kx-surface-border)",
            color: "var(--kx-ink)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "var(--kx-font-mono)",
            fontSize: "clamp(9px, 1.8cqmin, 22px)",
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {monogram}
        </div>
      ) : IconComp ? (
        <div
          data-logo-icon={item.name}
          aria-label={item.label ?? item.name}
          style={{
            width: imgBoxSize,
            height: imgBoxSize,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--kx-ink)",
            opacity: isMono ? 0.85 : 1,
            flexShrink: 0,
          }}
        >
          <IconComp
            aria-hidden="true"
            style={{
              width: "100%",
              height: "100%",
              display: "block",
            }}
          />
        </div>
      ) : (
        <img
          src={resolvedSrc}
          alt={item.label ?? item.name ?? ""}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          style={{
            height: imgBoxSize,
            width: item.rounded ? imgBoxSize : "auto",
            maxWidth: isPill ? "8cqmin" : "14cqmin",
            objectFit: item.rounded ? "cover" : "contain",
            borderRadius: item.rounded ? "9999px" : undefined,
            display: "block",
            filter: isMono
              ? `${itemEnter.filter && itemEnter.filter !== "none" ? itemEnter.filter + " " : ""}grayscale(1) contrast(1.12) opacity(0.88)`
              : itemEnter.filter !== "none"
                ? itemEnter.filter
                : undefined,
          }}
        />
      )}

      {item.label && (
        <span
          style={{
            fontFamily: "var(--kx-font-mono)",
            fontSize: "clamp(11px, 2.6cqmin, 30px)",
            fontWeight: 600,
            color: "var(--kx-muted)",
            whiteSpace: "nowrap",
            lineHeight: 1.2,
          }}
        >
          {item.label}
        </span>
      )}
    </div>
  );
};

export const LogoRowView: React.FC<{ node: LogoRowNode }> = ({ node }) => {
  const { localT, parentDelay, assets, inGrid } = useSceneTime();
  const effectiveDelay = parentDelay + (inGrid ? 0 : node.delay);

  return (
    <div
      data-component="LogoRow"
      data-style={node.rowStyle}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: toLogoGapCss(node.gap),
        maxWidth: "min(84cqw, 100%)",
        margin: "0 auto",
      }}
    >
      {node.items.map((item, idx) => (
        <LogoItemTile
          key={`${item.src ?? item.name ?? "logo"}-${idx}`}
          item={item}
          index={idx}
          node={node}
          effectiveDelay={effectiveDelay}
          localT={localT}
          assets={assets}
        />
      ))}
    </div>
  );
};
