package com.igobyharshy.gatekeeper.engine

/** What the accessibility service saw on screen, reduced to what the rules need. */
data class ScreenSnapshot(
    val pkg: String,
    val className: String?,
    /** Lower-cased visible text and content descriptions, in tree order. */
    val texts: List<String>,
    val viewIds: Set<String>,
    /** Lower-cased content descriptions / texts of nodes that are selected (tabs). */
    val selectedLabels: Set<String>,
    /** Browser address bar text, when the app is a browser and the bar was found. */
    val url: String?,
    /** Settings page title (toolbar), when available. */
    val pageTitle: String?,
    /** App name in an "App info" header, when on an App info page. */
    val entityHeader: String?,
)
