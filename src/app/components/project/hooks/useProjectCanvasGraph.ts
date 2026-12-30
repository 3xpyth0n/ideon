import React, { useState, useEffect, useCallback, useRef } from "react";
import type { ActiveResizeSnap } from "@components/project/HelperLinesContext";
import {
  Node,
  Edge,
  useReactFlow,
  NodeChange,
  NodeChangeset,
  EdgeChangeset,
  Connection,
  addEdge,
} from "@xyflow/react";
import {
  computeLongestSideViewport,
  getNodesBoundsWithFallback,
  getReactFlowViewportSize,
  toFlowPadding,
} from "@components/project/utils/fitViewport";
import { v4 as uuidv4 } from "uuid";
import { toast } from "sonner";
import { UserPresence } from "./useProjectCanvasState";
import { BlockData } from "@components/project/CanvasBlock";
import { useI18n } from "@providers/I18nProvider";
import {
  DEFAULT_BLOCK_WIDTH,
  DEFAULT_BLOCK_HEIGHT,
  DEFAULT_KANBAN_BLOCK_WIDTH,
  DEFAULT_KANBAN_BLOCK_HEIGHT,
  DEFAULT_DATABASE_BLOCK_WIDTH,
  DEFAULT_DATABASE_BLOCK_HEIGHT,
  CORE_BLOCK_X,
  CORE_BLOCK_Y,
  CORE_BLOCK_WIDTH,
  CORE_BLOCK_HEIGHT,
} from "@components/project/utils/constants";
import {
  clampBottomRightRect,
  getAdjustedPosition,
  Rect,
} from "@components/project/utils/collision";
import {
  calculateHelperLines,
  HelperLine,
} from "@components/project/utils/alignment";
import {
  computeRigidGroupPositions,
  DragSession,
} from "@components/project/utils/groupDrag";
import * as Y from "yjs";
import { parseFolderMetadata, parseFrameMetadata } from "@lib/metadata-parsers";
import { safeReadYText } from "@lib/projectContentSafety";
import { validateFolderLinkRules } from "@lib/folder-link-rules";
import { deleteSubCanvasRecursive } from "@components/project/subcanvas/subCanvasUtils";
import {
  computeHiddenNodeIds,
  getDescendantIds,
} from "@components/project/utils/visibility";
import {
  isBlockContentLocked,
  isBlockPositionLocked,
} from "@components/project/utils/locks";
import { cloneKanbanMetadataForDuplicate } from "@components/project/kanbanModel";
import {
  CENTER_ANCHOR_ID,
  CENTER_ANCHOR_SIZE,
  CENTER_ANCHOR_POSITION,
} from "@components/project/CanvasCenterAnchor";

const FIT_DURATION = 800;
const FIT_PADDING = 0.12;
const FIT_MIN_ZOOM = 0.1;
const FIT_MAX_ZOOM_SELECTED = 2;
const FIT_MAX_ZOOM_ALL = 1;
const SNAP_THRESHOLD_PX = 8;

function getCoreRect(nodes: Node<BlockData>[]): Rect {
  const core = nodes.find((n) => n.type === "core");
  if (core) {
    const width = core?.measured?.width || core?.width || CORE_BLOCK_WIDTH;
    const height = core?.measured?.height || core?.height || CORE_BLOCK_HEIGHT;
    const x = core?.position.x ?? CORE_BLOCK_X;
    const y = core?.position.y ?? CORE_BLOCK_Y;
    return { x, y, width, height };
  }
  // Sub-canvas: no core block — repel from the 56x56 anchor, not the 640x480 default.
  return {
    x: CENTER_ANCHOR_POSITION.x,
    y: CENTER_ANCHOR_POSITION.y,
    width: CENTER_ANCHOR_SIZE,
    height: CENTER_ANCHOR_SIZE,
  };
}

interface UseProjectCanvasGraphProps {
  currentUser: UserPresence | null;
  blocks: Node<BlockData>[];
  links: Edge[];
  setBlocks: (
    blocks:
      Node<BlockData>[] | ((blocks: Node<BlockData>[]) => Node<BlockData>[]),
    options?: { recordInUndo?: boolean },
  ) => void;
  setLinks: (
    links: Edge[] | ((lks: Edge[]) => Edge[]),
    options?: { recordInUndo?: boolean },
  ) => void;
  deleteBlocks: (ids: string[]) => void;
  deleteLinks: (ids: string[]) => void;
  updateMyPresence: (presence: Partial<UserPresence>) => void;
  setContextMenu: (
    val: {
      id?: string;
      type: "block" | "pane" | "edge";
      top: number;
      left: number;
    } | null,
  ) => void;
  contextMenu: {
    id?: string;
    type: "block" | "pane" | "edge";
    top: number;
    left: number;
  } | null;
  isReadOnly?: boolean;
  markUndoBoundary: () => void;
  yDoc: Y.Doc | null;
}

export const useProjectCanvasGraph = ({
  currentUser,
  blocks,
  links,
  setBlocks,
  setLinks,
  deleteBlocks,
  deleteLinks,
  updateMyPresence,
  setContextMenu,
  contextMenu,
  isReadOnly = false,
  markUndoBoundary,
  yDoc,
}: UseProjectCanvasGraphProps) => {
  const { dict } = useI18n();
  const { screenToFlowPosition, fitView, setViewport } = useReactFlow();
  const [helperLines, setHelperLines] = useState<HelperLine[]>([]);
  const [isShiftPressed, setIsShiftPressed] = useState(false);
  const activeResizeSnapRef = useRef<ActiveResizeSnap | null>(null);
  const setActiveResizeSnap = useCallback((snap: ActiveResizeSnap | null) => {
    activeResizeSnapRef.current = snap;
  }, []);
  const lastDragPositionRef = useRef<{
    blockId: string;
    position: { x: number; y: number };
  } | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Shift" && !isShiftPressed) {
        setIsShiftPressed(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        setIsShiftPressed(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [isShiftPressed]);

  const applyLongestSideFit = useCallback(
    (targetBlocks: Node<BlockData>[], maxZoom: number) => {
      const bounds = getNodesBoundsWithFallback(targetBlocks as Node[]);
      const viewportSize = getReactFlowViewportSize();

      if (!bounds || !viewportSize) {
        fitView({
          nodes: targetBlocks,
          duration: FIT_DURATION,
          maxZoom,
          padding: toFlowPadding(FIT_PADDING),
        });
        return;
      }

      const nextViewport = computeLongestSideViewport(bounds, viewportSize, {
        padding: FIT_PADDING,
        minZoom: FIT_MIN_ZOOM,
        maxZoom,
      });

      setViewport(nextViewport, { duration: FIT_DURATION });
    },
    [fitView, setViewport],
  );

  const handleFitView = useCallback(() => {
    const selectedBlocks = blocks.filter((b) => b.selected);
    if (selectedBlocks.length > 0)
      applyLongestSideFit(selectedBlocks, FIT_MAX_ZOOM_SELECTED);
    else if (blocks.length === 0)
      setViewport({ x: 0, y: 0, zoom: 1 }, { duration: FIT_DURATION });
    else applyLongestSideFit(blocks, FIT_MAX_ZOOM_ALL);
  }, [blocks, setViewport, applyLongestSideFit]);

  const onEdgeContextMenu = useCallback(
    (event: React.MouseEvent | MouseEvent, edge: Edge) => {
      event.preventDefault();
      if (isReadOnly) return;

      // Select the edge when right-clicked/double-tapped
      setLinks((prevLinks) => {
        const isAlreadySelected = prevLinks.find(
          (l) => l.id === edge.id,
        )?.selected;
        if (isAlreadySelected) return prevLinks;

        return prevLinks.map((l) => ({
          ...l,
          selected: l.id === edge.id,
        }));
      });

      setContextMenu({
        id: edge.id,
        type: "edge",
        top: (event as React.MouseEvent).clientY,
        left: (event as React.MouseEvent).clientX,
      });
    },
    [setContextMenu, setLinks, isReadOnly],
  );

  const applyWithUndoBoundary = useCallback(
    (operation: () => void) => {
      markUndoBoundary();
      operation();
      markUndoBoundary();
    },
    [markUndoBoundary],
  );

  const applyMutation = useCallback(
    ({
      blocksUpdate,
      linksUpdate,
    }: {
      intent: string;
      blocksUpdate?: (blocks: Node<BlockData>[]) => Node<BlockData>[];
      linksUpdate?: (lks: Edge[]) => Edge[];
    }) => {
      if (!blocksUpdate && !linksUpdate) {
        return;
      }

      applyWithUndoBoundary(() => {
        if (blocksUpdate) {
          setBlocks(blocksUpdate, { recordInUndo: true });
        }
        if (linksUpdate) {
          setLinks(linksUpdate, { recordInUndo: true });
        }
      });
    },
    [applyWithUndoBoundary, setBlocks, setLinks],
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        !(event.target as HTMLElement).closest(".context-menu") &&
        contextMenu
      )
        setContextMenu(null);
    };
    if (contextMenu)
      document.addEventListener("mousedown", handleClickOutside, true);
    return () =>
      document.removeEventListener("mousedown", handleClickOutside, true);
  }, [contextMenu, setContextMenu]);

  const handleDeleteBlock = useCallback(
    (blockIdOrIds: string | string[]) => {
      if (isReadOnly) return;
      const ids = Array.isArray(blockIdOrIds) ? blockIdOrIds : [blockIdOrIds];

      // Filter out core blocks from deletion
      const deletableIds = ids.filter((id) => {
        const block = blocks.find((b) => b.id === id);
        return block?.type !== "core";
      });

      if (deletableIds.length === 0) return;

      const idSet = new Set(deletableIds);

      applyWithUndoBoundary(() => {
        deleteBlocks(deletableIds);

        // Clean up namespaced sub-canvas data for any deleted sub-canvas blocks.
        if (yDoc) {
          for (const id of deletableIds) {
            const block = blocks.find((b) => b.id === id);
            if (block?.type === "subcanvas") {
              deleteSubCanvasRecursive(yDoc, id);
            }
          }
        }

        const linksToRemove = links
          .filter((l) => idSet.has(l.source) || idSet.has(l.target))
          .map((l) => l.id);
        if (linksToRemove.length > 0) {
          deleteLinks(linksToRemove);
        }
      });
    },
    [
      deleteBlocks,
      deleteLinks,
      blocks,
      links,
      isReadOnly,
      applyWithUndoBoundary,
      yDoc,
    ],
  );

  const onBlocksChange = useCallback(
    (changeset: NodeChangeset) => {
      if (isReadOnly) return;
      const changes = changeset.toArray();
      const toRemove = changes
        .filter((c): c is { id: string; type: "remove" } => c.type === "remove")
        .map((c) => c.id);

      if (toRemove.length > 0) {
        handleDeleteBlock(toRemove);
      }

      // Keep core resize constrained by nearby blocks
      const coreChanges = changes.filter((c) => {
        if (!("id" in c)) return false;
        const block = blocks.find((b) => b.id === c.id);
        return block?.type === "core";
      });

      if (coreChanges.length > 0) {
        const dimChange = coreChanges.find((c) => c.type === "dimensions");
        if (
          dimChange &&
          dimChange.type === "dimensions" &&
          dimChange.dimensions
        ) {
          const processedChanges = changes
            .map((c) => {
              if (
                c.type === "position" &&
                blocks.find((b) => b.id === c.id)?.type === "core"
              ) {
                return null;
              }
              return c;
            })
            .filter(Boolean) as NodeChange[];

          setBlocks((nds) => {
            const next = new NodeChangeset(processedChanges).applyTo(
              nds,
            ) as Node<BlockData>[];
            const core = next.find((n) => n.type === "core");

            if (!core) {
              return next;
            }

            const clampedCoreRect = clampBottomRightRect(
              getCoreRect(next),
              next
                .filter((n) => n.type !== "core")
                .map((n) => ({
                  x: n.position.x,
                  y: n.position.y,
                  width: n.measured?.width || n.width || DEFAULT_BLOCK_WIDTH,
                  height:
                    n.measured?.height || n.height || DEFAULT_BLOCK_HEIGHT,
                })),
            );

            if (
              clampedCoreRect.x === core.position.x &&
              clampedCoreRect.y === core.position.y &&
              clampedCoreRect.width ===
                (core.measured?.width || core.width || CORE_BLOCK_WIDTH) &&
              clampedCoreRect.height ===
                (core.measured?.height || core.height || CORE_BLOCK_HEIGHT)
            ) {
              return next;
            }

            return next.map((n) =>
              n.type === "core"
                ? {
                    ...n,
                    position: { x: clampedCoreRect.x, y: clampedCoreRect.y },
                    width: clampedCoreRect.width,
                    height: clampedCoreRect.height,
                  }
                : n,
            );
          });
          return;
        }
      }

      // If there's an active drag session, ignore position changes for dragging session members
      const session = dragSessionRef.current;
      // Prevent core dragging and handle collapsed folders moving children
      const filteredChanges = changes.filter((c) => {
        if (c.type === "position" && c.position) {
          const block = blocks.find((b) => b.id === c.id);
          if (block?.type === "core") return false;
          // Ignore position changes for dragging session members
          if (session && c.dragging && session.memberIds.has(c.id))
            return false;
        }
        return c.type !== "remove";
      });

      const descendantChanges: NodeChange[] = [];
      filteredChanges.forEach((c) => {
        if (c.type === "position" && c.position && c.dragging) {
          const block = blocks.find((b) => b.id === c.id);
          if (block && block.type === "folder") {
            const metadata = parseFolderMetadata(block.data?.metadata);
            if (metadata.isCollapsed) {
              const dx = c.position.x - block.position.x;
              const dy = c.position.y - block.position.y;
              if (dx !== 0 || dy !== 0) {
                const descendantIds = getDescendantIds(block.id, links);
                descendantIds.delete(block.id);
                descendantIds.forEach((descId) => {
                  const descBlock = blocks.find((b) => b.id === descId);
                  if (descBlock) {
                    descendantChanges.push({
                      id: descId,
                      type: "position",
                      position: {
                        x: descBlock.position.x + dx,
                        y: descBlock.position.y + dy,
                      },
                      dragging: c.dragging,
                    });
                  }
                });
              }
            }
          }
        }
      });

      const snap = activeResizeSnapRef.current;
      const snapMovesX =
        snap !== null &&
        (snap.handle === "left" ||
          snap.handle === "top-left" ||
          snap.handle === "bottom-left");
      const snapMovesY =
        snap !== null &&
        (snap.handle === "top" ||
          snap.handle === "top-left" ||
          snap.handle === "top-right");
      const resolvedChanges = snap
        ? filteredChanges.map((c) => {
            if (!("id" in c) || c.id !== snap.id) return c;
            if (c.type === "dimensions" && c.dimensions) {
              if (c.resizing === false) activeResizeSnapRef.current = null;
              return {
                ...c,
                dimensions: { width: snap.width, height: snap.height },
              };
            }
            if (c.type === "position" && c.position) {
              return {
                ...c,
                position: {
                  x: snapMovesX ? snap.x : c.position.x,
                  y: snapMovesY ? snap.y : c.position.y,
                },
              };
            }
            return c;
          })
        : filteredChanges;

      if (resolvedChanges.length > 0 || descendantChanges.length > 0) {
        setBlocks(
          (blocks) =>
            new NodeChangeset([
              ...resolvedChanges,
              ...descendantChanges,
            ]).applyTo(blocks) as Node<BlockData>[],
        );
      }
    },
    [handleDeleteBlock, setBlocks, blocks, links, isReadOnly],
  );

  const onLinksChange = useCallback(
    (changeset: EdgeChangeset) => {
      if (isReadOnly) return;
      const changes = changeset.toArray();
      const toRemove = changes
        .filter((c): c is { id: string; type: "remove" } => c.type === "remove")
        .map((c) => c.id);

      if (toRemove.length > 0) {
        applyWithUndoBoundary(() => {
          deleteLinks(toRemove);
        });
        return;
      }

      const hasUndoableChanges = changes.some(
        (change) => change.type !== "select",
      );
      if (!hasUndoableChanges) {
        setLinks((lks) => changeset.applyTo(lks || []), {
          recordInUndo: false,
        });
        return;
      }

      applyWithUndoBoundary(() => {
        setLinks((lks) => changeset.applyTo(lks || []), {
          recordInUndo: true,
        });
      });
    },
    [deleteLinks, isReadOnly, applyWithUndoBoundary, setLinks],
  );

  const onConnect = useCallback(
    (params: Connection) => {
      if (isReadOnly) return;
      if (!params.source || !params.target) return;
      if (params.source === params.target) return;

      const targetBlock = blocks.find((b) => b.id === params.target);
      // Strict enforcement: Core blocks cannot be targets
      if (targetBlock?.type === "core") return;

      const link: Edge = {
        ...params,
        id: `e${params.source}-${params.target}`,
        type: "connection",
        markerEnd: "connection-arrow",
        data: { label: "" },
        zIndex: 2000,
      };

      const violatedRule = validateFolderLinkRules(
        blocks.map((block) => ({
          id: block.id,
          type: block.type,
          data: {
            blockType: block.data?.blockType,
            metadata: block.data?.metadata,
          },
        })),
        [...links, { source: link.source, target: link.target }],
      );

      if (violatedRule) {
        if (violatedRule.code === "folder_to_core") {
          toast.error(
            dict.blocks.folderCannotLinkToCore ||
              "Folder blocks cannot target the core block.",
          );
        } else if (violatedRule.code === "folder_reverse_link") {
          toast.error(
            dict.blocks.folderReverseLinkForbidden ||
              "Reverse folder links are not allowed.",
          );
        } else if (violatedRule.code === "folder_multiple_parents") {
          toast.error(
            dict.blocks.folderSingleParentOnly ||
              "A block cannot depend on multiple folders.",
          );
        } else if (violatedRule.code === "folder_collapsed_source") {
          toast.error(dict.blocks.folderCollapsedSourceForbidden);
        }
        return;
      }

      applyWithUndoBoundary(() => {
        setLinks((lks) => addEdge(link, lks || []), { recordInUndo: true });
      });
    },
    [setLinks, blocks, links, isReadOnly, dict.blocks, applyWithUndoBoundary],
  );

  const applyFolderVisibility = useCallback(
    (nodes: Node<BlockData>[], graphLinks: Edge[]) => {
      const hiddenIds = computeHiddenNodeIds(nodes, graphLinks);
      return nodes.map((node) => {
        const shouldHide = hiddenIds.has(node.id);
        if (node.hidden === shouldHide) {
          return node;
        }

        return {
          ...node,
          hidden: shouldHide,
        };
      });
    },
    [],
  );

  const handleToggleFolderCollapse = useCallback(
    (folderId: string, isCollapsed: boolean) => {
      if (isReadOnly) return;

      applyWithUndoBoundary(() => {
        setBlocks(
          (currentNodes) => {
            const updatedNodes = currentNodes.map((node) => {
              if (node.id !== folderId) {
                return node;
              }

              const metadata = parseFolderMetadata(node.data?.metadata);

              return {
                ...node,
                data: {
                  ...node.data,
                  metadata: JSON.stringify({ ...metadata, isCollapsed }),
                },
              };
            });

            return applyFolderVisibility(updatedNodes, links);
          },
          { recordInUndo: true },
        );
      });
    },
    [
      applyFolderVisibility,
      isReadOnly,
      links,
      applyWithUndoBoundary,
      setBlocks,
    ],
  );

  const duplicateBlock = useCallback(
    (blockId: string) => {
      if (isReadOnly) return null;
      const src = blocks.find((b) => b.id === blockId);
      if (!src) return null;
      if (src.type === "core") return null;

      const newId = uuidv4();
      const offset = 20;

      const srcContent = src.data?.yText
        ? safeReadYText(src.data.yText as Y.Text, src.data?.content as string)
        : (src.data?.content as string) || "";

      const newData = {
        ...(src.data as Record<string, unknown>),
        content: srcContent,
        updatedAt: new Date().toISOString(),
        lastEditor: currentUser?.username || src.data?.lastEditor,
      } as Partial<BlockData>;

      if (src.data?.blockType === "kanban") {
        const clonedMetadata = cloneKanbanMetadataForDuplicate({
          raw: src.data?.metadata,
          sourceBlockId: blockId,
          targetBlockId: newId,
        });

        if (clonedMetadata !== undefined) {
          newData.metadata = clonedMetadata;
        }
      }

      // Remove runtime-only props
      delete newData.yText;
      delete newData.onContentChange;
      delete newData.onFocus;
      delete newData.onBlur;

      const blockWidth = src.width || DEFAULT_BLOCK_WIDTH;
      const blockHeight = src.height || DEFAULT_BLOCK_HEIGHT;

      const newBlock: Node<BlockData> = {
        ...src,
        id: newId,
        position: {
          x: (src.position?.x || 0) + offset,
          y: (src.position?.y || 0) + offset,
        },
        width: blockWidth,
        height: blockHeight,
        style: { ...(src.style || {}), width: blockWidth, height: blockHeight },
        selected: true,
        data: newData as BlockData,
      } as unknown as Node<BlockData>;

      applyMutation({
        intent: "Created new block",
        // Deselect existing nodes/links and add the new block as selected
        blocksUpdate: (nds) => [
          ...nds.map((n) => ({ ...n, selected: false })),
          newBlock,
        ],
        linksUpdate: (lks) => lks.map((l) => ({ ...l, selected: false })),
      });

      return newId;
    },
    [blocks, applyMutation, currentUser, isReadOnly],
  );

  useEffect(() => {
    const hiddenIds = computeHiddenNodeIds(blocks, links);
    const hasVisibilityDiff = blocks.some(
      (node) => (node.hidden || false) !== hiddenIds.has(node.id),
    );

    if (!hasVisibilityDiff) {
      return;
    }

    setBlocks((currentNodes) => applyFolderVisibility(currentNodes, links));
  }, [blocks, links, setBlocks, applyFolderVisibility]);

  const onBlockDragStart = useCallback(
    (_: MouseEvent | TouchEvent, block: Node) => {
      if (isReadOnly) return;
      if (block.type === "core") return;
      setContextMenu(null);
      updateMyPresence({ draggingBlockId: block.id });

      // Get all selected blocks that are draggable
      const selectedBlocks = blocks.filter(
        (b) =>
          b.selected && b.type !== "core" && !isBlockPositionLocked(b.data),
      );

      if (selectedBlocks.length >= 2) {
        // Collect all member ids including descendants
        const memberIds = new Set<string>();
        const initialPositions = new Map<string, { x: number; y: number }>();

        selectedBlocks.forEach((b) => {
          memberIds.add(b.id);
          initialPositions.set(b.id, { ...b.position });

          // Add folder descendants if collapsed
          if (b.type === "folder") {
            const metadata = parseFolderMetadata(b.data?.metadata);
            if (metadata.isCollapsed) {
              const descendantIds = getDescendantIds(b.id, links);
              descendantIds.forEach((descId) => {
                const descBlock = blocks.find((db) => db.id === descId);
                if (descBlock) {
                  memberIds.add(descId);
                  initialPositions.set(descId, { ...descBlock.position });
                }
              });
            }
          }

          // Add frame children if frame is anchor and not holding shift
          if (b.type === "frame" && b.id === block.id && !isShiftPressed) {
            const metadata = parseFrameMetadata(b.data?.metadata);
            metadata.childBlockIds.forEach((childId) => {
              const childBlock = blocks.find((cb) => cb.id === childId);
              if (childBlock) {
                memberIds.add(childId);
                initialPositions.set(childId, { ...childBlock.position });
              }
            });
          }
        });

        dragSessionRef.current = {
          anchorId: block.id,
          initialPositions,
          memberIds,
        };
      } else {
        dragSessionRef.current = null;
      }
    },
    [
      setContextMenu,
      updateMyPresence,
      isReadOnly,
      blocks,
      links,
      isShiftPressed,
    ],
  );

  const onBlockDrag = useCallback(
    (_: MouseEvent | TouchEvent, block: Node) => {
      if (isReadOnly) return;
      if (block.type === "core") return;

      const session = dragSessionRef.current;
      const excludeIds = session ? session.memberIds : new Set<string>();

      const { helperLines: activeHelperLines, snappedPosition } =
        calculateHelperLines(
          block as Node<BlockData>,
          blocks,
          SNAP_THRESHOLD_PX,
          isShiftPressed,
          excludeIds,
        );

      setHelperLines(activeHelperLines);

      const position = snappedPosition || block.position;

      const blockRect = {
        x: position.x,
        y: position.y,
        width: block.measured?.width || block.width || DEFAULT_BLOCK_WIDTH,
        height: block.measured?.height || block.height || DEFAULT_BLOCK_HEIGHT,
      };

      const adjustedPos = getAdjustedPosition(blockRect, getCoreRect(blocks));

      lastDragPositionRef.current = {
        blockId: block.id,
        position: adjustedPos,
      };

      if (session && session.memberIds.has(block.id)) {
        // Multi-drag: compute rigid group positions
        const newPositions = computeRigidGroupPositions(session, adjustedPos);

        setBlocks((blocks) =>
          blocks.map((b) => {
            const newPos = newPositions.get(b.id);
            if (newPos) {
              return { ...b, position: newPos } as Node<BlockData>;
            }
            return b;
          }),
        );
      } else {
        // Single block drag: existing behavior
        if (
          adjustedPos.x !== block.position.x ||
          adjustedPos.y !== block.position.y
        ) {
          const dx = adjustedPos.x - block.position.x;
          const dy = adjustedPos.y - block.position.y;

          let descendantIds = new Set<string>();
          if (block.type === "folder") {
            const metadata = parseFolderMetadata(block.data?.metadata);
            if (metadata.isCollapsed) {
              descendantIds = getDescendantIds(block.id, links);
              descendantIds.delete(block.id);
            }
          }

          let frameChildIds = new Set<string>();
          if (block.type === "frame" && !isShiftPressed) {
            const metadata = parseFrameMetadata(block.data?.metadata);
            frameChildIds = new Set(metadata.childBlockIds);
          }

          setBlocks((blocks) =>
            blocks.map((b) => {
              if (b.id === block.id) {
                return { ...b, position: adjustedPos } as Node<BlockData>;
              }
              if (descendantIds.has(b.id)) {
                return {
                  ...b,
                  position: { x: b.position.x + dx, y: b.position.y + dy },
                } as Node<BlockData>;
              }
              if (frameChildIds.has(b.id)) {
                return {
                  ...b,
                  position: { x: b.position.x + dx, y: b.position.y + dy },
                } as Node<BlockData>;
              }
              return b;
            }),
          );
        }
      }
    },
    [setBlocks, blocks, links, isReadOnly, isShiftPressed],
  );

  const onBlockDragStop = useCallback(
    (_: MouseEvent | TouchEvent, block: Node) => {
      if (isReadOnly) return;
      if (block.type === "core") return;
      updateMyPresence({ draggingBlockId: null });
      setHelperLines([]);

      const lastPosition = lastDragPositionRef.current;
      const finalPosition =
        lastPosition?.blockId === block.id
          ? lastPosition.position
          : block.position;

      lastDragPositionRef.current = null;

      const session = dragSessionRef.current;
      dragSessionRef.current = null;

      if (session) {
        // Multi-drag: save all moved blocks
        applyMutation({
          intent: "Moved blocks",
          blocksUpdate: (currentBlocks) =>
            currentBlocks.map((b) => {
              const newPos = session.initialPositions.get(b.id);
              if (newPos) {
                // Compute final position using anchor's final position
                const anchorInitial = session.initialPositions.get(
                  session.anchorId,
                )!;
                const dx = finalPosition.x - anchorInitial.x;
                const dy = finalPosition.y - anchorInitial.y;
                return {
                  ...b,
                  position: { x: newPos.x + dx, y: newPos.y + dy },
                } as Node<BlockData>;
              }
              return b;
            }),
        });
      } else {
        // Single block drag: existing behavior
        if (block.type === "frame" && !isShiftPressed) {
          const metadata = parseFrameMetadata(block.data?.metadata);
          const childIds = new Set(metadata.childBlockIds);
          applyMutation({
            intent: "Moved frame",
            blocksUpdate: (currentBlocks) =>
              currentBlocks.map((b) => {
                if (b.id === block.id) {
                  return {
                    ...block,
                    position: finalPosition,
                  } as Node<BlockData>;
                }
                if (childIds.has(b.id)) {
                  return { ...b } as Node<BlockData>;
                }
                return b;
              }),
          });
          return;
        }

        applyMutation({
          intent: "Moved block",
          blocksUpdate: (currentBlocks) =>
            currentBlocks.map((b) =>
              b.id === block.id
                ? ({ ...block, position: finalPosition } as Node<BlockData>)
                : b,
            ),
        });
      }

      if (session) {
        // For multi-drag, skip frame association (we'll handle only the anchor)
        return;
      }

      if (block.type === "frame") return;

      const blockWidth =
        block.measured?.width || block.width || DEFAULT_BLOCK_WIDTH;
      const blockHeight =
        block.measured?.height || block.height || DEFAULT_BLOCK_HEIGHT;
      const blockCenterX = finalPosition.x + blockWidth / 2;
      const blockCenterY = finalPosition.y + blockHeight / 2;

      const overlappingFrame = blocks.find(
        (b) =>
          b.type === "frame" &&
          b.id !== block.id &&
          blockCenterX >= b.position.x &&
          blockCenterX <= b.position.x + (b.width || 600) &&
          blockCenterY >= b.position.y &&
          blockCenterY <= b.position.y + (b.height || 400),
      );

      const previousFrame = blocks.find(
        (b) =>
          b.type === "frame" &&
          parseFrameMetadata(b.data?.metadata).childBlockIds.includes(block.id),
      );

      if (
        overlappingFrame?.id === previousFrame?.id &&
        !overlappingFrame &&
        !previousFrame
      ) {
        return;
      }

      applyMutation({
        intent: "Updated frame children",
        blocksUpdate: (currentBlocks) =>
          currentBlocks.map((b) => {
            if (b.type !== "frame") return b;
            const meta = parseFrameMetadata(b.data?.metadata);
            let childBlockIds = meta.childBlockIds;

            if (
              b.id === overlappingFrame?.id &&
              !childBlockIds.includes(block.id)
            ) {
              childBlockIds = [...childBlockIds, block.id];
            } else if (
              b.id === previousFrame?.id &&
              b.id !== overlappingFrame?.id
            ) {
              childBlockIds = childBlockIds.filter((id) => id !== block.id);
            } else {
              return b;
            }

            return {
              ...b,
              data: {
                ...b.data,
                metadata: JSON.stringify({ ...meta, childBlockIds }),
              },
            } as Node<BlockData>;
          }),
      });
    },
    [applyMutation, updateMyPresence, isReadOnly, blocks, isShiftPressed],
  );

  const onContentChange = useCallback(
    (
      blockId: string,
      content: string,
      updatedAt: string,
      lastEditor: string,
      metadata?: string | Record<string, unknown>,
      title?: string,
      reactions?: {
        emoji: string;
        count: number;
        users: (string | { id: string; username: string })[];
      }[],
    ) => {
      setBlocks((blocks) =>
        blocks.map((b) =>
          b.id === blockId
            ? {
                ...b,
                data: {
                  ...b.data,
                  content,
                  updatedAt,
                  lastEditor,
                  ...(metadata !== undefined ? { metadata } : {}),
                  ...(title !== undefined ? { title } : {}),
                  ...(reactions !== undefined ? { reactions } : {}),
                },
              }
            : b,
        ),
      );
    },
    [blocks, links, setBlocks],
  );

  const onResizeCallback = useCallback(() => {
    if (isReadOnly) return;
  }, [isReadOnly]);

  const onResizeEndCallback = useCallback(
    (
      blockId: string,
      params: { width: number; height: number; x?: number; y?: number },
    ) => {
      if (isReadOnly) return;
      const block = blocks.find((b) => b.id === blockId);
      if (!block || block.type === "core") return;
      if (isBlockPositionLocked(block.data)) return;
      setHelperLines([]);

      const adjustedPos = getAdjustedPosition(
        {
          x: params.x !== undefined ? params.x : block.position.x,
          y: params.y !== undefined ? params.y : block.position.y,
          width: params.width,
          height: params.height,
        },
        getCoreRect(blocks),
      );

      applyMutation({
        intent: "Resized block",
        blocksUpdate: (blocks) =>
          blocks.map((b) =>
            b.id === blockId
              ? {
                  ...b,
                  width: params.width,
                  height: params.height,
                  position: adjustedPos,
                  style: {
                    ...b.style,
                    width: params.width,
                    height: params.height,
                  },
                }
              : b,
          ),
      });
    },
    [applyMutation, blocks, isReadOnly],
  );

  const onBlockContextMenu = useCallback(
    (event: React.MouseEvent | MouseEvent, block: Node) => {
      event.preventDefault();
      if (isReadOnly) return;
      if (block.type === "core") {
        setContextMenu(null);
        return;
      }

      // Ensure the block is selected when right-clicked
      setBlocks((prevBlocks) => {
        const isAlreadySelected = prevBlocks.find(
          (b) => b.id === block.id,
        )?.selected;
        if (isAlreadySelected) return prevBlocks;

        return prevBlocks.map((b) => ({
          ...b,
          selected: b.id === block.id,
        }));
      });

      setContextMenu({
        id: block.id,
        type: "block",
        top: (event as React.MouseEvent).clientY,
        left: (event as React.MouseEvent).clientX,
      });
    },
    [setContextMenu, setBlocks],
  );

  const onPaneContextMenu = useCallback(
    (event: React.MouseEvent | MouseEvent) => {
      event.preventDefault();
      if (isReadOnly) return;
      setContextMenu({
        type: "pane",
        top:
          (event as MouseEvent).clientY ?? (event as React.MouseEvent).clientY,
        left:
          (event as MouseEvent).clientX ?? (event as React.MouseEvent).clientX,
      });
    },
    [setContextMenu, isReadOnly],
  );

  const handleCreateBlock = useCallback(
    (
      pos?: { x: number; y: number },
      connectFromId?: string,
      blockType:
        | "text"
        | "link"
        | "file"
        | "github"
        | "palette"
        | "contact"
        | "video"
        | "snippet"
        | "checklist"
        | "kanban"
        | "sketch"
        | "shell"
        | "folder"
        | "frame"
        | "webhook"
        | "cron"
        | "mermaid"
        | "plantuml"
        | "subcanvas"
        | "database"
        | "aframe" = "text",
      initialContent: string = "",
      initialMetadata?: Record<string, unknown>,
    ) => {
      if (isReadOnly) return null;
      if (!currentUser) return null;

      const isDatabase = blockType === "database";
      const isSketch = blockType === "sketch";
      const isKanban = blockType === "kanban";
      const isFrame = blockType === "frame";
      const isDiagram = blockType === "mermaid" || blockType === "plantuml";
      const blockWidth = isDatabase
        ? DEFAULT_DATABASE_BLOCK_WIDTH
        : isSketch
          ? 600
          : isKanban
            ? DEFAULT_KANBAN_BLOCK_WIDTH
            : isFrame
              ? 600
              : isDiagram
                ? 680
                : DEFAULT_BLOCK_WIDTH;
      const blockHeight = isDatabase
        ? DEFAULT_DATABASE_BLOCK_HEIGHT
        : isSketch
          ? 450
          : isKanban
            ? DEFAULT_KANBAN_BLOCK_HEIGHT
            : isFrame
              ? 400
              : isDiagram
                ? 480
                : DEFAULT_BLOCK_HEIGHT;

      const screenPos = pos
        ? null
        : {
            x: contextMenu?.left ?? window.innerWidth / 2,
            y: contextMenu?.top ?? window.innerHeight / 2,
          };

      const position = getAdjustedPosition(
        {
          x: pos ? pos.x : screenToFlowPosition(screenPos!).x,
          y: pos ? pos.y : screenToFlowPosition(screenPos!).y,
          width: blockWidth,
          height: blockHeight,
        },
        getCoreRect(blocks),
      );

      const newBlockId = uuidv4();
      const defaultMetadataByType: Partial<
        Record<typeof blockType, Record<string, unknown>>
      > = {
        palette: { colors: [] },
        checklist: { items: [] },
        folder: { isCollapsed: false },
        frame: { color: "#3b82f6", childBlockIds: [] },
        webhook: {
          ruleCreated: false,
          enabled: true,
          source: "custom",
          triggerEvent: "*",
          action: "set_state",
          actionParams: { state: "success" },
          stateDecayMinutes: 1440,
        },
        cron: {
          ruleCreated: false,
          enabled: true,
          schedule: "0 9 * * *",
          action: "set_state",
          actionParams: { state: "success" },
        },
        database: { columns: [], rows: [] },
        aframe: {
          preset: "none",
          source: "",
          primitives: [],
          hotspots: [],
          assets: [],
          camera: { fov: 75, position: [0, 2, 2], lookAt: [0, 0.5, 0] },
        },
      };
      const resolvedMetadata =
        initialMetadata || defaultMetadataByType[blockType];

      const newBlock: Node<BlockData> = {
        id: newBlockId,
        type: blockType,
        position,
        width: blockWidth,
        height: blockHeight,
        style: { width: blockWidth, height: blockHeight },
        zIndex: isFrame ? 0 : 1,
        data: {
          title: "",
          content: initialContent,
          metadata: resolvedMetadata
            ? JSON.stringify(resolvedMetadata)
            : undefined,
          ownerId: currentUser.id,
          authorName: currentUser.username,
          authorColor: currentUser.color,
          blockType,
          isLocked: false,
          isContentLocked: false,
          isPositionLocked: false,
          updatedAt: new Date().toISOString(),
          lastEditor: currentUser.username,
          isEditingLink: false,
          isEditingGithub: false,
        },
      };

      if (connectFromId) {
        const fromBlock = blocks.find((b) => b.id === connectFromId);
        const fromRect = fromBlock
          ? {
              position: fromBlock.position,
              width: fromBlock.width || DEFAULT_BLOCK_WIDTH,
              height: fromBlock.height || DEFAULT_BLOCK_HEIGHT,
            }
          : connectFromId === CENTER_ANCHOR_ID
            ? {
                position: CENTER_ANCHOR_POSITION,
                width: CENTER_ANCHOR_SIZE,
                height: CENTER_ANCHOR_SIZE,
              }
            : null;
        if (fromRect) {
          const fromWidth = fromRect.width;
          const fromHeight = fromRect.height;
          const fromCenterX = (fromRect.position.x || 0) + fromWidth / 2;

          const isRight = position.x > fromCenterX;
          const isAnchor = connectFromId === CENTER_ANCHOR_ID;

          const sourceX =
            (fromRect.position.x || 0) + (isRight ? fromWidth : 0);
          const sourceY = (fromRect.position.y || 0) + fromHeight * 0.5;
          const targetX = position.x + (isRight ? 0 : blockWidth);
          const targetY = position.y + blockHeight * 0.5;

          const sourceHandle = isRight
            ? isAnchor
              ? "e"
              : "right"
            : isAnchor
              ? "w"
              : "left";

          const newLink: Edge = {
            id: uuidv4(),
            source: connectFromId,
            target: newBlockId,
            type: "connection",
            sourceHandle,
            targetHandle: isRight ? "left" : "right",
            markerEnd: "connection-arrow",
            data: {
              sourceX,
              sourceY,
              targetX,
              targetY,
              sourceOrientation: isRight ? "right" : "left",
              targetOrientation: isRight ? "left" : "right",
            },
          };

          applyMutation({
            intent: "Created block with connection",
            blocksUpdate: (blocks) => [...blocks, newBlock],
            linksUpdate: (lks) => [...lks, newLink],
          });
        }
      } else {
        applyMutation({
          intent: "Created new block",
          blocksUpdate: (nds) => [...nds, newBlock],
        });
      }

      setContextMenu(null);
      return newBlockId;
    },
    [
      currentUser,
      contextMenu,
      screenToFlowPosition,
      blocks,
      applyMutation,
      setContextMenu,
      isReadOnly,
    ],
  );

  const handleToggleContentLock = useCallback(
    (blockId: string, isContentLocked: boolean) => {
      if (isReadOnly) return;
      applyMutation({
        intent: isContentLocked
          ? "Locked block content"
          : "Unlocked block content",
        blocksUpdate: (blocks) =>
          blocks.map((n) =>
            n.id === blockId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    isLocked: isContentLocked,
                    isContentLocked,
                    isPositionLocked: isBlockPositionLocked(n.data),
                  },
                }
              : n,
          ),
      });
    },
    [applyMutation, isReadOnly],
  );

  const handleTogglePositionLock = useCallback(
    (blockId: string, isPositionLocked: boolean) => {
      if (isReadOnly) return;
      applyMutation({
        intent: isPositionLocked
          ? "Locked block position"
          : "Unlocked block position",
        blocksUpdate: (blocks) =>
          blocks.map((n) =>
            n.id === blockId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    isLocked: isBlockContentLocked(n.data),
                    isContentLocked: isBlockContentLocked(n.data),
                    isPositionLocked,
                  },
                }
              : n,
          ),
      });
    },
    [applyMutation, isReadOnly],
  );

  const handleTransferBlock = useCallback(
    (
      blockId: string,
      newOwner: {
        id: string;
        username: string | null;
        displayName: string | null;
        color?: string;
      },
    ) => {
      if (isReadOnly) return;
      const block = blocks.find((b) => b.id === blockId);
      if (isBlockPositionLocked(block?.data)) return;
      applyMutation({
        intent: "Transferred block ownership",
        blocksUpdate: (blocks) =>
          blocks.map((n) =>
            n.id === blockId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    ownerId: newOwner.id,
                    authorName:
                      newOwner.displayName || newOwner.username || "Unknown",
                    authorColor: newOwner.color,
                  },
                }
              : n,
          ),
      });
    },
    [applyMutation, blocks, isReadOnly],
  );

  return {
    onBlocksChange,
    onLinksChange,
    onConnect,
    onBlockDragStart,
    onBlockDrag,
    onBlockDragStop,
    onContentChange,
    onResizeCallback,
    onResizeEndCallback,
    onBlockContextMenu,
    onEdgeContextMenu,
    onPaneContextMenu,
    handleCreateBlock,
    duplicateBlock,
    handleDeleteBlock,
    handleToggleContentLock,
    handleTogglePositionLock,
    handleToggleFolderCollapse,
    handleTransferBlock,
    handleFitView,
    helperLines,
    setHelperLines,
    isShiftPressed,
    setActiveResizeSnap,
  };
};
