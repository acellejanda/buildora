/*
    MIT License

    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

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
    */
import Task from "../../models/productivity/Task.js";
import Worker from "../../models/productivity/Worker.js";

// ======================================
// DISPLAY TASK MANAGEMENT
// ======================================

export const tasksPage = async (req, res) => {
  try {
    const tasks = await Task.findAll({
      order: [["createdAt", "DESC"]],
    });

    const workers = await Worker.findAll({
      order: [["name", "ASC"]],
    });

    return res.status(200).json({
      success: true,
      message: "Tasks loaded successfully",
      data: {
        tasks,
        workers,
      },
    });

  } catch (error) {
    console.error(
      "[PRODUCTIVITY] Failed to load tasks:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Could not load tasks.",
    });
  }
};

// ======================================
// CREATE NEW TASK
// ======================================

export const createTask = async (req, res) => {
  try {
    const {
      title,
      description,
      assignedWorkerId,
      dueDate,
      status
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: "Task title is required.",
      });
    }

    const task = await Task.create({
      title: String(title).trim(),
      description: description?.trim() || null,
      assignedWorkerId: assignedWorkerId || null,
      dueDate: dueDate || null,
      status: status || "Pending",
    });

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: task,
    });

  } catch (error) {
    console.error(
      "[PRODUCTIVITY] Failed to create task:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Could not create task.",
    });
  }
};