# How the Interview MCP Works

This document explains how the Interview MCP (Model Context Protocol) server helps you create high-quality, structured documents, such as a Product Requirements Document (PRD), through a simple, guided conversation with an AI assistant like Claude.

## The Challenge of the Blank Page

In a fast-paced technology company, clear and concise documentation is essential for aligning teams and building successful products. A Product Requirements Document (PRD) is a critical artifact that outlines a product's purpose, features, and functionality.

However, starting a PRD from scratch can be daunting. It's challenging to know what sections to include, what questions to answer, and how to structure the information for maximum clarity. This often leads to inconsistent documents that may miss key details, causing confusion and delays down the line.

The Interview MCP is designed to solve this "blank page" problem. It acts as an expert guide, turning a free-flowing conversation into a professionally structured document.

## A Better Way to Build Documents: The Guided Interview

The Interview MCP provides a set of tools that an AI assistant can use to interview you about your project. Instead of you needing to be an expert in document creation, the AI becomes the expert, asking you the right questions at the right time.

Our process is built on industry best practices for creating "one-pager" or "mini" PRDs. These documents prioritize clarity and conciseness to help teams make decisions and move quickly. They focus on answering the most critical questions:

*   **What problem are we solving and for whom?**
*   **What does success look like?**
*   **What are the key features and user flows?**

## Example Workflow: Creating a Mini-PRD

Let's walk through how you can use the Interview MCP with an AI assistant to create a Mini-PRD.

### Step 1: Start the Conversation

You begin by telling your AI assistant what you want to do.

> **You:** "I need to create a new Mini-PRD for a feature that allows users to save their favorite articles."

The assistant recognizes this request and uses the `mini-prd` tool with the `start` action. It confirms the process is starting and prepares to guide you through the first section.

### Step 2: Answer the First Set of Questions

The AI assistant will start with the first section of the PRD, typically the "Summary/TL;DR". It will retrieve the guiding questions for this section and ask you to provide the necessary information.

> **AI Assistant:** "Great. Let's start with the Summary. Can you tell me: What is the feature in one sentence? What's its key value proposition, and what are the main benefits to users?"

### Step 3: Provide Rich, Unstructured Input (The Power of Voice)

This is where the process becomes truly powerful. You don't need to write a perfectly polished response. You can simply talk or type your thoughts in a natural, conversational way. Using a voice-to-text feature on your device is highly effective here.

> **You (speaking naturally):** "Okay, so the main idea is that users, you know, they read a lot of articles on our platform, but right now there's no easy way for them to keep track of the ones they find really useful. They're probably just bookmarking them in their browser, which is a clunky experience. We want to give them a simple 'save' button on each article. When they click it, the article gets added to a personal library in their profile. The main benefit is convenience and helping them build a personal knowledge base directly within our ecosystem, which should increase engagement and time on site."

### Step 4: The AI Synthesizes Your Input

Your AI assistant takes your rich, unstructured conversational input and uses the MCP tools (`evaluate-section-quality` and `update-section`) to process it. The MCP compares your raw text against the guiding questions for the "Summary/TL;DR" section and synthesizes a concise, well-written draft that fits the structure of the PRD.

The AI will then confirm the synthesized content with you.

> **AI Assistant:** "Thanks. I've drafted the following for the 'Summary/TL;DR' section:
>
> *This feature provides users with the ability to save articles to a personal library within their profile. The key value proposition is to offer a convenient, integrated way for users to keep track of useful content, replacing the need for external bookmarking tools. The main benefits include improved user convenience and the creation of a personal knowledge base, which is expected to increase user engagement and time on site.*
>
> Does that accurately capture your intent?"

### Step 5: Iterate and Refine

You can now review the AI's work. If it's correct, you can move on. If it needs changes, you can provide feedback, and the AI will revise the content. This collaborative loop continues until the section is complete. You can also ask for improvement suggestions at any time using the `get_improvement_suggestions` tool.

### Step 6: Complete All Sections

You and the AI will repeat this process for every section of the Mini-PRD, from "Timeline" and "Problem Statement" to "Success Metrics" and "Partner Teams". The guided workflow ensures that all critical aspects of the product are considered and documented.

### Step 7: Export Your Professional Document

Once all sections are complete, you can ask the AI to generate the final document.

> **You:** "I'm happy with all the sections. Please generate the final PRD for me in Markdown."

The AI uses the `export_document` tool to create a clean, professionally formatted PRD that is ready to be shared with your colleagues and cross-functional partners.

## Why This Process Is Effective

The Interview MCP transforms document creation from a solitary writing task into an efficient, collaborative conversation.

*   **It Harnesses Natural Communication:** People are often better at explaining complex ideas by talking than by writing. The MCP is designed to capture the nuance and context from spoken, unstructured input and translate it into the clear, structured format required for professional communication.
*   **It Reduces Cognitive Load:** You can focus entirely on the *substance* of your ideas without getting bogged down by formatting, structure, or trying to remember every question you need to answer.
*   **It Ensures Consistency and Completeness:** The template-driven workflow guarantees that every PRD is comprehensive and follows a consistent structure, making them easier for stakeholders to read and understand.
*   **It Acts as an Expert Partner:** The AI assistant, powered by the Interview MCP, becomes a co-writer that helps you refine your thinking, clarify your goals, and produce a higher-quality final document.

By bridging the gap between natural conversation and structured documentation, the Interview MCP helps you and your team build better products, faster. 