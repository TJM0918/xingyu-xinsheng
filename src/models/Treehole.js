"use strict";

const mongoose = require("mongoose");
const { EMOTIONS, SCENE_TAG_KEYS, CAMPUS_LOCATION_KEYS } = require("../constants");

const comfortSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, maxlength: 1200 },
    provider: { type: String, enum: ["local", "llm"], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

/**
 * 发布时用服务端分析器算出的细粒度情绪坐标。
 * 前端按 (valence, arousal) 二维网格布点，所以这两个值必须逐条保存，
 * 不能再用 positive/negative/neutral 三档近似。
 */
const analysisSchema = new mongoose.Schema(
  {
    /** 算出这份结果的分析器版本；版本变化时启动回填会重算。 */
    version: { type: Number },
    /** 这份情绪是谁判的：词表还是模型。回填时用来保护模型结果不被覆盖。 */
    provider: { type: String, enum: ["lexicon", "llm"], default: "lexicon" },
    valence: { type: Number, min: -1, max: 1 },
    arousal: { type: Number, min: 0, max: 1 },
    dominant: { type: String },
    polarity: { type: String, enum: ["positive", "negative", "neutral"] },
    emotions: [
      {
        _id: false,
        label: { type: String },
        score: { type: Number },
      },
    ],
  },
  { _id: false }
);

const treeholeSchema = new mongoose.Schema(
  {
    content: {
      type: String,
      required: [true, "树洞内容不能为空"],
      trim: true,
      minlength: [1, "树洞内容不能为空"],
      maxlength: [500, "树洞内容不能超过 500 字"],
    },
    emotion: {
      type: String,
      enum: { values: EMOTIONS, message: "情绪类型必须是 positive、negative 或 neutral" },
      required: [true, "情绪类型不能为空"],
      index: true,
    },
    intensity: {
      type: Number,
      required: [true, "情绪强度不能为空"],
      min: [1, "情绪强度不能小于 1"],
      max: [10, "情绪强度不能大于 10"],
      validate: {
        validator: Number.isInteger,
        message: "情绪强度必须是 1~10 的整数",
      },
    },
    isPublic: {
      type: Boolean,
      default: false,
      index: true,
    },
    anonymousId: {
      type: String,
      required: true,
      select: false,
    },
    sceneTag: {
      type: String,
      enum: { values: SCENE_TAG_KEYS, message: "场景标签不在允许范围内" },
      default: "other",
      index: true,
    },
    campusLocation: {
      type: String,
      enum: { values: CAMPUS_LOCATION_KEYS, message: "校区/地点不在允许范围内" },
      default: "unspecified",
    },
    /** 时间胶囊：到这个时刻之后才可被公开列表和统计看见。 */
    publishAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    comfort: {
      type: comfortSchema,
      default: undefined,
    },
    analysis: {
      type: analysisSchema,
      default: undefined,
    },
    resonanceCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["active", "hidden"],
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

treeholeSchema.index({ isPublic: 1, status: 1, publishAt: 1, createdAt: -1 });
treeholeSchema.index({ anonymousId: 1, createdAt: -1 });
treeholeSchema.index({ sceneTag: 1, isPublic: 1, status: 1, createdAt: -1 });

treeholeSchema.virtual("visibility").get(function visibility() {
  if (!this.isPublic) return "private";
  return this.publishAt && this.publishAt.getTime() > Date.now() ? "scheduled" : "public";
});

module.exports = mongoose.model("Treehole", treeholeSchema);
