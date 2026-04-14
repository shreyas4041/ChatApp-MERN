import {
  ChangeDetectorRef,
  Component,
  OnInit,
  Renderer2,
  TemplateRef,
  ViewChild,
} from "@angular/core";
import { MatTableDataSource } from "@angular/material/table";
import { MatSort } from "@angular/material/sort";
import { MatDialog } from "@angular/material/dialog";
import { MatCheckboxChange } from "@angular/material/checkbox";
import { CdlService } from "src/app/service/cdl.service";
import { MatPaginator, PageEvent } from "@angular/material/paginator";
import { Sort } from "@angular/material/sort";
import { MatSnackBar } from "@angular/material/snack-bar";
import { FormControl } from "@angular/forms";
import { ActivatedRoute, Router } from "@angular/router";

interface CheckboxGroup {
  name: string;
  items: string[];
  selectedItems: { [key: string]: boolean };
}
@Component({
  selector: "app-jobs",
  templateUrl: "./jobs.component.html",
  styleUrls: ["./jobs.component.scss"],
})
export class JobsComponent implements OnInit {
  pageIndex: number = 1;
  pageSize: number = 10;
  sortBy: string = "";
  sortOrder: string = "";
  selectedButtonIndex: number = 0;
  totalCount: number = 0;
  expandedLogs = new Map<string, boolean>();
  expandedWellObjs = new Map<string, boolean>();
  displayedColumns: string[] = [
    "id",
    "status",
    "created_by",
    "started_at",
    "ended_at",
    "actions",
  ];
  displayedColumns1: string[] = [
    "id",
    "status",
    "created_by",
    "started_at",
    "ended_at",
  ];

  NotifiedUserTable: string[] = ["username", "email"];
  notifiedUserData: any[] = [];
  jobNotificationTable: string[] = ["created_at", "message"];
  jobNotificationData: any[] = [];
  jobSummaryData: any = [];
  errorMessage: string = "";
  wellLogs: {
    [key: string]: { dateTimeLogs: any[]; measuredDepthLogs: any[] };
  } = {};

  wells: any;
  viewJobID: any = null;
  redirectFromReport: any = false;
  isBackToReport: any = false;

  jobCounts: { [state: string]: number } = {};
  iswitsmlLoading: boolean = false; // Set default to false
  selectedFilter: string = "";
  expandedWells = new Map<number, boolean>();
  selectedContent: string = "";
  selectedElement: HTMLElement | null = null;
  // defaultJobData = [];
  defaultJobData: any[] = [];
  // jobStatusCount: any[] = [];
  jobStatusCount: { [key: string]: number } = {};

  jobdetails = {
    job_number: "105",
    status: "In Progress",
    well_name: "REV DRAGONS BREATH T8",
    wellbore_name: "original_hole",
    well_uid: "test uid",
    log_details: [],
    witsml_data_object: {
      well: true,
      wellbore: true,
      depth_log: false,
      time_log: true,
      trajectory: true,
      Tabular: true,
      BHARun: true,
      Fluid_report: true,
      Wellbore_geometry: false,
      Formulation: false,
      Risk: true,
    },
  };

  wellFilterData = [
    //
    {
      wellName: "SND 14 23 FED COM 001 P26 226H",
      wellBoreName: "PV7739-00",

      wellUID: "2568-AER-00",
      spudDate: "2023-12-26 13:41:01",
      logs: [
        {
          name: "TIME_PITS",
          selected: true,
          curves: [
            // { name: "BIRDEP", selected: false },
            // { name: "BITDEP", selected: true },
            // { name: "BLOCKCOMP", selected: true },
            // { name: "BVEL", selected: true },
          ],
          startDate: null,
          endDate: null,
          type: "time",
        },
      ],
      BHA_run: [],
      fluidReport: [],
      formation_marker: [],
      message: [],
      mud_log: [],
      rig: [],
      risk: [],
      trajectory: [],
      tubular: [],
      wb_geometry: [],
      cement_job: [],
      target: [],
    },
  ];

  // Mapping backend names to frontend display names
  displayNameMapping: { [key: string]: string } = {
    bha_run: "BHA Run",
    cement_job: "Cement Job",
    formation_marker: "Formation Marker",
    message: "Messages",
    mud_log: "Mud Log",
    risk: "Risk",
    target: "Target",
    trajectory: "Trajectory",
    tubular: "Tubular",
    wb_geometry: "Wellbore Geometry",
    rig: "Rig",
    log: "Log",
  };

  wellInfoForCreateJob: any = [];
  //  wellCheckboxGroups:  any = [];
  wellCheckboxGroups: { [key: string]: any[] } = {}; // Define as a map for well groups
  wellWISTMLGroups: { [key: string]: any[] } = {}; // Define as a map for well groups

  permisionData: any;
  selectedJob: any;
  maxHeight: number = 510;
  maxHeight1: number = 510;

  search: string = "";
  openDialog = false;
  isJobDetailsVisible = false; // To toggle visibility of job details
  witsmlDataArray: { name: string; status: boolean }[] = []; // WITSML table data
  isLoading = false; // Loading indicator
  JobData = [];

  filteredJobs = new MatTableDataSource<any>([]);
  jobLenght: number = 0;

  jobStatusDescriptions: { [key: string]: string } = {
    running: "The job is currently running.",
    error: "The job encountered an error and could not complete.",
    canceled: "The job was intentionally stopped before completion.",
    complete: "The job finished successfully.",
  };

  jobstateMap: { [key: string]: string } = {
    running: "In Progress",
    error: "Failed",
    canceled: "Cancelled",
    complete: "Completed",
  };

  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild("deleteJobDialog") deleteJobDialog!: TemplateRef<any>;
  @ViewChild("errorMsgJobDialog") errorMsgJobDialog!: TemplateRef<any>;

  constructor(
    private cdlService: CdlService,
    private dialog: MatDialog,
    private cd: ChangeDetectorRef,
    private snackBar: MatSnackBar,
    private router: Router,
    private renderer: Renderer2,
    private activeRoute: ActivatedRoute
  ) {}

  private initializeCheckboxGroups(): void {
    // Initialize checkbox groups for each well
    this.wellFilterData.forEach((well: any) => {
      const groupNames = [
        "BHA_run",
        "fluidReport",
        "formation_marker",
        "message",
        "mud_log",
        "rig",
        "risk",
        "trajectory",
        "tubular",
        "cement_job",
        "target",
      ];

      this.wellCheckboxGroups[well.wellName] = groupNames.map((groupName) => {
        const items = well[groupName] || [];
        const selectedItems: { [key: string]: boolean } = {};

        items.forEach((item: any) => {
          selectedItems[item] = false;
        });

        return {
          name: groupName,
          items: items,
          selectedItems: selectedItems,
        };
      });
    });
  }

  private initializeWISTMLGroups(): void {
    // Initialize checkbox groups for each well
    this.wellFilterData.forEach((well: any) => {
      const groupNames = [
        "BHA_run",
        "fluidReport",
        "formation_marker",
        "message",
        "mud_log",
        "rig",
        "risk",
        "trajectory",
        "tubular",
        "cement_job",
        "target",
        "log",
      ];

      this.wellWISTMLGroups[well.wellName] = groupNames.map((groupName) => {
        return {
          name: groupName,
        };
      });
    });
  }

  ngOnInit() {
    const permision: any[] = JSON.parse(
      localStorage.getItem("userPerm") || "[]"
    );

    this.permisionData = permision.find(
      (permision) => permision.name === "job"
    );

    this.initializeCheckboxGroups();
    this.initializeWISTMLGroups();

    this.calculateMaxHeight();
    this.calculateMaxHeight1();
    window.addEventListener("resize", this.calculateMaxHeight1.bind(this));

    window.addEventListener("resize", this.calculateMaxHeight.bind(this));
    document.body.classList.add("Jobs-Page");

    this.activeRoute.queryParams.subscribe((params) => {
      this.viewJobID = params["jobInformation"]
        ? JSON.parse(params["jobInformation"])
        : null;
      this.redirectFromReport = params["redirectFromReport"];

      if (this.redirectFromReport && this.viewJobID != null) {
        this.isBackToReport = true;
        this.viewJob(this.viewJobID);
        //this.isFilterList = !this.isFilterList;
        // this.openFilterDialog();
        // this.removeQueryParam();
      }
    });

    this.fetchJobDataWithFilter(
      this.pageIndex,
      this.pageSize,
      this.selectedFilter
    );

    this.fetchJobStatusCount();

    // this.searchControl.valueChanges.subscribe((searchValue) => {
    //   searchValue = (searchValue ?? "").toLowerCase();

    //   if (!searchValue) {
    //     this.filteredUsers = [...this.notifiedUserData]; // Reset to full list
    //     return;
    //   }
    //   this.filteredUsers = this.notifiedUserData.filter(
    //     (item) =>
    //       item.email.toLowerCase().includes(searchValue) ||
    //       item.username.toLowerCase().includes(searchValue)
    //   );
    // });
  }

  ngAfterViewInit() {
    this.filteredJobs.sort = this.sort;
    this.filteredJobs.paginator = this.paginator;
    if (this.paginator) {
      // Check if paginator is initialized
      this.paginator.page.subscribe((event) => {
        const pageIndex = event.pageIndex + 1;
        const pageSize = event.pageSize;
        this.onPageChange(event);
        // this.fetchJobData(pageIndex, pageSize);
      });
    }
  }

  isWellObjExpanded(wellId: number, wellObjName: string): boolean {
    const key = `${wellId}-${wellObjName}`;
    return this.expandedWellObjs.get(key) || false;
  }

  toggleWellObj(wellId: number, wellObjName: string): void {
    const key = `${wellId}-${wellObjName}`;
    if (this.expandedWellObjs.has(key)) {
      this.expandedWellObjs.delete(key);
    } else {
      this.expandedWellObjs.set(key, true);
    }
    this.highLightedObjectIsOpen();
  }

  getSelectedCurveNames(curves: any[]): string {
    if (!curves || curves.length === 0) {
      return "";
    }
    return curves
      .filter((curve) => curve.selected) // Filter the selected curves
      .map((curve) => curve.name) // Map to their names
      .join(", "); // Join them with commas
  }

  getWellProperty(well: any, property: string): any {
    return well[property]; // This will access dynamic properties
  }

  // Toggle well expanded state
  toggleWell(wellId: number): void {
    const currentState = this.expandedWells.get(wellId) || false;
    this.expandedWells.set(wellId, !currentState);
    this.highLightedObjectIsOpen();
  }

  highLightedObjectIsOpen() {
    setTimeout(() => {
      var wistmlTreeDiv = document.getElementById("witsml-details-div");
      if (wistmlTreeDiv != null) {
        var divLength = wistmlTreeDiv.querySelectorAll(".highlightXML").length;
        if (divLength < 1) {
          this.selectedContent = "";
        }
      }
    }, 300);
  }

  // Check if a well is expanded
  isWellExpanded(wellId: number): boolean {
    return this.expandedWells.get(wellId) || false;
  }

  toggleLog(wellId: number, wellObjName: string, logName: string): void {
    const key = `${wellId}-${wellObjName}-${logName}`;
    if (this.expandedLogs.has(key)) {
      this.expandedLogs.delete(key);
    } else {
      this.expandedLogs.set(key, true);
    }
    this.highLightedObjectIsOpen();
  }

  isLogExpanded(wellId: number, wellObjName: string, logName: string): boolean {
    const key = `${wellId}-${wellObjName}-${logName}`;
    return this.expandedLogs.get(key) || false;
  }

  // Update content on log data click
  onLogDataClick(event: Event, logDataXMl: any): void {
    this.selectedContent = this.formatXml(logDataXMl);

    // Remove the highlight class from the previously selected element
    if (this.selectedElement) {
      this.renderer.removeClass(this.selectedElement, "highlightXML");
    }

    // Set the new selected element
    const target = event.currentTarget as HTMLElement;
    this.selectedElement = target;

    // Apply the new highlight class
    this.renderer.addClass(target, "highlightXML");

    //   this.selectedContent = this.formatXml(logDataXMl);

    //   // Remove the highlight from the previously selected element
    // if (this.selectedElement) {
    //   this.selectedElement.style.backgroundColor = "";
    // }

    // // Set the new selected element
    // const target = event.currentTarget as HTMLElement;
    // this.selectedElement = target;

    // // Apply new highlight
    // target.style.backgroundColor = "#c5e9ff"; // Change this color as needed
  }

  // Helper function to format XML with indentation and newlines
  formatXml(xml: string): string {
    let formatted = "";
    // Insert newlines between tags
    const reg = /(>)(<)(\/*)/g;
    xml = xml.replace(reg, "$1\n$2$3");
    let pad = 0;
    xml.split("\n").forEach((node) => {
      if (node.match(/.+<\/\w[^>]*>$/)) {
        // Node with both opening and closing tags on the same line
        const indent = new Array(pad + 1).join("  ");
        formatted += indent + node + "\n";
      } else if (node.match(/^<\/\w/)) {
        // Closing tag: decrease indent
        if (pad > 0) {
          pad -= 1;
        }
        const indent = new Array(pad + 1).join("  ");
        formatted += indent + node + "\n";
      } else if (node.match(/^<\w[^>]*[^\/]>.*$/)) {
        // Opening tag that is not self-closing: add indent then increase indent
        const indent = new Array(pad + 1).join("  ");
        formatted += indent + node + "\n";
        pad += 1;
      } else {
        // Self-closing tag or text
        const indent = new Array(pad + 1).join("  ");
        formatted += indent + node + "\n";
      }
    });
    return formatted;
  }

  onCheckboxChange(event: MatCheckboxChange, log: any) {
    if (!log.selected) {
      // Reset inner fields when deselecting a log
      log.curves.forEach((curve: any) => (curve.selected = false));
      log.startDate = null;
      log.endDate = null;
      log.startDepth = null;
      log.endDepth = null;
    }
  }

  isItemSelected(wellName: string, groupName: string, item: string): boolean {
    const groups = this.wellCheckboxGroups[wellName];
    const group = groups?.find((g) => g.name === groupName);
    return group ? !!group.selectedItems[item] : false;
  }

  onItemSelectionChange(
    wellName: string,
    groupName: string,
    item: string,
    event: MatCheckboxChange
  ): void {
    const groups = this.wellCheckboxGroups[wellName];
    const group = groups?.find((g) => g.name === groupName);
    if (group) {
      group.selectedItems[item] = event.checked;
    }
  }

  selectWellButton(index: number): void {
    this.selectedButtonIndex = index;
    console.log(this.wellFilterData[index]);
  }

  openDeleteDialog(job: any): void {
    if (job.status != "running") {
      this.snackBar.open("Only job that is In Progress can be canceled.", "", {
        duration: 4000,
        horizontalPosition: "right", // Positions the snackbar to the right
        verticalPosition: "top",
      });
    } else {
      this.selectedJob = job;
      this.dialog.open(this.deleteJobDialog);
    }
  }

  closeDialog(): void {
    this.dialog.closeAll();
  }

  // confirmDelete(): void {
  //   console.log("Job deleted:", this.selectedJob);
  //   this.closeDialog();
  // }
  confirmDelete(): void {
    // Logic to delete the job
    this.isLoading = true; // Stop loading indicator
    this.cdlService.deleteJobById(this.selectedJob.id).subscribe({
      next: (response) => {
        // this.fetchJobData();
        this.fetchJobDataWithFilter(
          1,
          10,
          undefined,
          undefined,
          undefined,
          undefined
        );
        this.snackBar.open(response.message, "", {
          duration: 4000,
          horizontalPosition: "right", // Positions the snackbar to the right
          verticalPosition: "top",
        });

        if (response.status === "Success") {
          // this.filteredUser.data = this.userData;
        }
      },
      error: (error) => {
        this.isLoading = false; // Stop loading indicator
        console.error("Error fetching user data:", error);
        this.snackBar.open(error.error.detail, "", {
          duration: 4000,
          horizontalPosition: "right", // Positions the snackbar to the right
          verticalPosition: "top",
        });
      },
      complete: () => {
        this.isLoading = false; // Stop loading indicator
      },
    });
    this.closeDialog();
  }

  fetchJobStatusCount() {
    this.isLoading = true; // Start loading indicator
    this.cdlService.getJobStatusCount().subscribe({
      next: (response) => {
        console.log("response", response);
        if (response.status === "Success") {
          this.jobStatusCount = response.data as { [key: string]: number };
          // const runningCount = this.jobStatusCount['running'];

          console.log("this.jobStatusCount", this.jobStatusCount);
          // const runningCount = this.jobStatusCount.running;

          // this.userData = response.data.data || [];
          // this.filteredUser.data = this.userData;
          // this.filteredUser.sort = this.sort;
        }
        // this.ngAfterViewInit();
      },
      error: (error) => {
        this.isLoading = true; // Stop loading indicator
        console.error("Error fetching user data:", error);
      },
      complete: () => {
        this.isLoading = false; // Stop loading indicator
      },
    });
  }

  fetchJobDataWithFilter(
    pageIndex: number,
    pageSize: number,
    status?: string,
    id?: number,
    sortBy?: string,
    sortOrder?: string
  ): void {
    this.isLoading = true; // Show loader

    this.cdlService
      .getJobList(pageIndex, pageSize, status, id, sortBy, sortOrder)
      .subscribe({
        next: (response) => {
          this.defaultJobData = response.results || [];
          this.jobLenght = this.defaultJobData.length;
          this.totalCount = response.count || 0;

          this.filteredJobs = new MatTableDataSource(this.defaultJobData);
          console.log("this.filteredJobs", this.filteredJobs);
          // Update paginator properties
          if (this.paginator) {
            this.paginator.length = this.totalCount;
            this.paginator.pageIndex = pageIndex - 1;
            this.paginator.pageSize = pageSize;
          }

          this.filteredJobs.sort = this.sort;
        },
        error: (error) => {
          this.isLoading = false; // Show loader

          console.error("Error fetching job data:", error);
        },
        complete: () => {
          this.isLoading = false; // Hide loader
        },
      });
  }

  // fetchJobData(pageIndex: number = 1, pageSize: number = 10) {
  //   // this.isLoading = true;
  //   this.fetchJobDataWithFilter(pageIndex, pageSize);
  // }

  updateJobCounts(defaultJobData: any) {
    this.jobCounts = {};
    defaultJobData.forEach((job: any) => {
      this.jobCounts[job.status] = (this.jobCounts[job.status] || 0) + 1;
      console.log("this.jobCounts", this.jobCounts);
    });
  }

  calculateMaxHeight() {
    const screenHeight = window.innerHeight;
    const headerHeight = 300; // Approx height for header
    const footerHeight = 3; // Approx height for footer
    const padding = 10; // Padding/margin adjustment
    this.maxHeight = screenHeight - headerHeight - footerHeight - padding;
  }
  calculateMaxHeight1() {
    const screenHeight = window.innerHeight;
    const headerHeight = 100; // Approx height for header
    const footerHeight = 20; // Approx height for footer
    const padding = 20; // Padding/margin adjustment
    this.maxHeight1 = screenHeight - headerHeight - footerHeight - padding;
  }

  applySearch() {
    this.filteredJobs.filter = this.search.trim().toLowerCase();
  }

  applySearchById(searchValue: any) {
    console.log("Search:", searchValue);
    // pageIndex = 1;
    // pageSize  = 10;
    // const id = searchValue;
    this.fetchJobDataWithFilter(1, 10, undefined, searchValue);
  }

  prepareWitsmlDataArray() {
    this.witsmlDataArray = Object.entries(
      this.jobdetails.witsml_data_object
    ).map(([name, status]) => ({ name, status }));
  }

  toggleJobStatus(job: any) {
    console.log("job", job.job_number);
    if (job.status === "New" || job.status === "Stop") {
      job.status = "In-progress";
      job.started = new Date().toISOString();
    } else {
      job.status = "Stop";
    }
  }

  selectWellFilter(index: number): void {
    this.selectedButtonIndex = index;
    console.log(this.wellFilterData[index]);
  }

  viewJob(job: any) {
    this.iswitsmlLoading = true; // Set to true when starting the data fetch
    this.selectedContent = "";
    this.selectedJob = [job];
    console.log("this.selectedJob", this.selectedJob);
    this.isJobDetailsVisible = true;
    this.prepareWitsmlDataArray();

    this.isLoading = true;
    var jobInfoObj = {
      job_id: job.id,
    };
    this.cdlService.getJobInfo(jobInfoObj).subscribe({
      next: (response) => {
        console.log("response===>>>>", response);
        this.wellInfoForCreateJob = response.selection;

        // Initialize checkbox groups for each well
        this.wellInfoForCreateJob.forEach((well: any) => {
          const groupNames = [
            "bha_run",
            "cement_job",
            "formation_marker",
            "message",
            "mud_log",
            "risk",
            "target",
            "trajectory",
            "tubular",
            "wb_geometry",
            "rig",
          ];

          this.wellCheckboxGroups[well.uid_well + well.uid_wellbore] =
            groupNames.map((groupName) => {
              const items = well[groupName] || [];
              return {
                name: groupName,
                items: items.map((item: any) => ({
                  ...item,
                  selected: item.selected || false, // Ensure a `selected` property exists
                })),
              };
            });

          this.cd.detectChanges();
        });

        // this.defaultJobData = response.results || [];
        // this.jobLenght = this.defaultJobData.length;
        // this.filteredJobs = new MatTableDataSource(this.defaultJobData); // Wrap the data in MatTableDataSource
        // this.updateJobCounts(this.defaultJobData);
        // this.filteredJobs.sort = this.sort;
      },
      error: (error) => {
        this.isLoading = false;
        this.snackBar.open(error.error.displayMsgs, "", {
          duration: 4000,
          horizontalPosition: "right", // Positions the snackbar to the right
          verticalPosition: "top",
        });
        // console.error("Error fetching job data:", error);
      },
      complete: () => {
        this.isLoading = false;
      },
    });

    this.cdlService.getWITSMLData(jobInfoObj).subscribe({
      next: (response) => {
        //this.wellInfoForCreateJob = response.selection;

        // this.wells = response.selection;

        this.wells = response.selection;

        // Initialize checkbox groups for each well
        this.wells.forEach((well: any) => {
          const groupNames = [
            "log",
            "bha_run",
            "cement_job",
            "formation_marker",
            "message",
            "mud_log",
            "risk",
            "target",
            "trajectory",
            "tubular",
            "wb_geometry",
            "rig",
          ];

          this.wellWISTMLGroups[well.uid_well] = groupNames.map((groupName) => {
            const items = well[groupName] || [];
            return {
              name: groupName,
            };
          });
        });

        this.cd.detectChanges();
      },
      error: (error) => {
        this.iswitsmlLoading = false; // Set to true when starting the data fetch

        console.error("Error fetching job data:", error);
      },
      complete: () => {
        this.iswitsmlLoading = false; // Set to true when starting the data fetch
        this.isLoading = false;
      },
    });

    // getNotifiedUserList() {
    // Fetch Notified User List
    this.cdlService.getNotifiedUserList(jobInfoObj.job_id).subscribe({
      next: (response) => {
        if (response.status == "Success") {
          // Convert response to table format correctly
          this.notifiedUserData = response.notified_users.map((user: any) => ({
            jobID: response.jobID, // Assign jobID to each entry (if available)
            email: user.email,
            username: user.username,
          }));

          // this.filteredUsers = [...this.notifiedUserData]; // Copy for filtering
        }
      },
      error: (error) => {
        //this.isLoading = false;
        console.error("Error fetching job data:", error);
      },
      complete: () => {
        //this.isLoading = false;
      },
    });

    this.cdlService.getJobNotificationList(jobInfoObj.job_id).subscribe({
      next: (response) => {
        if (response.status == "Success") {
          // Convert response to table format correctly
          this.jobNotificationData = response.notifications;
          // .map((user: any) => ({
          //   jobID: response.jobID, // Assign jobID to each entry (if available)
          //   email: user.email,
          //   username: user.username,
          // }));
        }
      },
      error: (error) => {
        //this.isLoading = false;
        console.error("Error fetching job data:", error);
      },
      complete: () => {
        // this.isLoading = false;
      },
    });

    this.cdlService.getJobSummay(jobInfoObj).subscribe({
      next: (response) => {
        // console.log("job summary response===>>>>", response);
        this.jobSummaryData = response;

        if (this.jobSummaryData?.selection?.length > 0) {
          this.wellLogs = {}; // Reset logs map
          this.jobSummaryData.selection.forEach((well: any) => {
            if (well?.well_name) {
              this.wellLogs[well.well_name] = {
                dateTimeLogs:
                  well.log?.filter(
                    (log: any) => log.index_type === "date time"
                  ) || [],
                measuredDepthLogs:
                  well.log?.filter(
                    (log: any) => log.index_type === "measured depth"
                  ) || [],
              };
            }
          });
        }
      },
      error: (error) => {
        this.isLoading = false;
        console.error("Error fetching job data:", error);
      },
      complete: () => {
        this.isLoading = false;
      },
    });

    // }
  }

  openErrorDialog(errorMsg: string): void {
    this.errorMessage = errorMsg; // Set the message before opening the dialog
    this.dialog.open(this.errorMsgJobDialog);
  }

  getCounts(data: any[]): {
    total: number;
    transformation_success: number;
    transformation_failed: number;
    errorMessage: string;
    extraction_success: number;
    extraction_failed: number;
  } {
    const total = data.length;
    const transformation_success = data.filter(
      (item) => item.transformation_isSuccess === "success"
    ).length;
    const transformation_failed = data.filter(
      (item) => item.transformation_isSuccess === "fail"
    ).length;
    const errorMessage =
      data.find((item) => item.transformation_isSuccess === "fail")
        ?.transformation_errorText || "No errors";
    const extraction_success = data.filter(
      (item) =>
        item.extraction_isSuccess === true ||
        item.extraction_isSuccess === "true"
    ).length;
    const extraction_failed = data.filter(
      (item) =>
        item.extraction_isSuccess === false ||
        item.extraction_isSuccess === "false"
    ).length;
    return {
      total,
      transformation_success,
      transformation_failed,
      errorMessage,
      extraction_success,
      extraction_failed,
    };
  }

  getErrorMessage(log: any): string {
    // If extraction succeeded but transformation failed, use transformation error
    if (
      log.extraction_isSuccess === true &&
      log.transformation_isSuccess === "fail" &&
      log.transformation_errorText &&
      log.transformation_errorText.trim() !== ""
    ) {
      return log.transformation_errorText;
    }
    // If extraction failed, use extraction error text
    if (
      log.extraction_isSuccess === false &&
      log.extraction_errorText &&
      log.extraction_errorText.trim() !== ""
    ) {
      return log.extraction_errorText;
    }
    // If extraction status is not provided but transformation failed, use transformation error text
    if (
      (log.extraction_isSuccess === null ||
        log.extraction_isSuccess === undefined) &&
      log.transformation_isSuccess === "fail" &&
      log.transformation_errorText &&
      log.transformation_errorText.trim() !== ""
    ) {
      return log.transformation_errorText;
    }
    return "";
  }

  getWellErrorMessage(
    extraction_isSuccess: boolean | null | undefined,
    transformation_isSuccess: string,
    extraction_errorText: string,
    transformation_errorText: string
  ): string {
    // If extraction succeeded but transformation failed, use transformation error
    if (
      extraction_isSuccess === true &&
      transformation_isSuccess === "fail" &&
      transformation_errorText &&
      transformation_errorText.trim() !== ""
    ) {
      return transformation_errorText;
    }

    // If extraction failed, use extraction error text
    if (
      extraction_isSuccess === false &&
      extraction_errorText &&
      extraction_errorText.trim() !== ""
    ) {
      return extraction_errorText;
    }

    // If extraction status is not provided but transformation failed, use transformation error text
    if (
      (extraction_isSuccess === null || extraction_isSuccess === undefined) &&
      transformation_isSuccess === "fail" &&
      transformation_errorText &&
      transformation_errorText.trim() !== ""
    ) {
      return transformation_errorText;
    }

    return "";
  }

  getStatus(log: any): string {
    const hasExtraction =
      log.extraction_isSuccess !== null &&
      log.extraction_isSuccess !== undefined;
    const hasTransformation =
      log.transformation_isSuccess !== null &&
      log.transformation_isSuccess !== undefined;

    if (hasExtraction && hasTransformation) {
      return log.extraction_isSuccess === true
        ? log.transformation_isSuccess
        : "fail";
    } else if (hasExtraction) {
      return log.extraction_isSuccess === true ? "success" : "fail";
    } else if (hasTransformation) {
      return log.transformation_isSuccess;
    }

    return "--";
  }

  getWellStatus(
    extraction_isSuccess: boolean | null | undefined,
    transformation_isSuccess: string | null | undefined
  ): string {
    const hasExtraction =
      extraction_isSuccess !== null && extraction_isSuccess !== undefined;
    const hasTransformation =
      transformation_isSuccess !== null &&
      transformation_isSuccess !== undefined;

    if (hasExtraction && hasTransformation) {
      return extraction_isSuccess === true
        ? transformation_isSuccess || "--"
        : "fail";
    } else if (hasExtraction) {
      return extraction_isSuccess === true ? "success" : "fail";
    } else if (hasTransformation) {
      return transformation_isSuccess || "--";
    }

    return "--";
  }

  createNewJob() {
    this.router.navigate(["/filter"], {
      queryParams: { redirectFromJob: true },
    });
  }

  editJob(job_id: any) {
    console.log("Edit job:", job_id);
    this.router.navigate(["/filter"], { queryParams: { job_id: job_id } });
  }

  onSortChange(event: Sort): void {
    // this.pageIndex = 1; // Reset to first page on sort
    this.sortBy = event.active;
    this.sortOrder = event.direction;
    this.fetchJobDataWithFilter(
      this.pageIndex,
      this.pageSize,
      this.selectedFilter,
      undefined,
      this.sortBy,
      this.sortOrder
    );
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.fetchJobDataWithFilter(
      this.pageIndex,
      this.pageSize,
      this.selectedFilter,
      undefined,
      this.sortBy,
      this.sortOrder
    );
  }

  goBack() {
    if (this.isBackToReport == true) {
      this.router.navigate(["/report"], { queryParams: { backFromJob: true } });
    } else {
      this.isJobDetailsVisible = false;
    }
  }

  // filterByState(state: string) {
  //   if (this.selectedFilter === state) {
  //     // Reset the filter
  //     this.filteredJobs.data = this.defaultJobData; // Update data property directly
  //     this.selectedFilter = null;
  //   } else {
  //     // Apply the filter
  //     const filteredData = this.defaultJobData.filter(
  //       (job: any) => job.status === state
  //     );
  //     this.filteredJobs.data = filteredData; // Update data property directly
  //     this.selectedFilter = state;
  //   }
  // }

  filterByState(state: string) {
    // const pageIndex = this.paginator?.pageIndex + 1 || 1;
    // const pageSize = this.paginator?.pageSize || 10;
    if (this.selectedFilter === state) {
      // Reset the filter
      this.selectedFilter = "";
      this.fetchJobDataWithFilter(
        this.pageIndex,
        this.pageSize,
        undefined,
        undefined,
        this.sortBy,
        this.sortOrder
      );
    } else {
      // Apply the filter
      this.selectedFilter = state;
      this.fetchJobDataWithFilter(
        this.pageIndex,
        this.pageSize,
        state,
        undefined,
        this.sortBy,
        this.sortOrder
      );
    }
  }

  refreshJobDetails(): void {
    this.selectedFilter = "";

    // this.fetchJobData();
    this.fetchJobDataWithFilter(
      this.pageIndex,
      this.pageSize,
      undefined,
      undefined,
      undefined,
      undefined
    );
  }

  deleteJob(job: any): void {
    this.openDeleteDialog(job); // Set the job to confirm deletion
  }

  // this.jobStatusDescriptions = {

  // };

  getStartedAt(log: any): string {
    if (
      log.extraction_startedAt !== null &&
      log.extraction_startedAt !== undefined
    ) {
      return this.getFormattedDate(log.extraction_startedAt);
    } else if (
      log.transformation_startedAt !== null &&
      log.transformation_startedAt !== undefined
    ) {
      return this.getFormattedDate(log.transformation_startedAt);
    }
    return "--";
  }

  getEndedAt(log: any): string {
    if (
      log.transformation_endedAt !== null &&
      log.transformation_endedAt !== undefined
    ) {
      return this.getFormattedDate(log.transformation_endedAt);
    } else if (
      log.extraction_endedAt !== null &&
      log.extraction_endedAt !== undefined
    ) {
      return this.getFormattedDate(log.extraction_endedAt);
    }
    return "--";
  }

  getFormattedDate(dateString: string | null): string {
    if (!dateString) return "--";
    const date = new Date(dateString);
    return (
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(date.getDate()).padStart(2, "0")} ` +
      `${String(date.getHours()).padStart(2, "0")}:${String(
        date.getMinutes()
      ).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}`
    );
  }
}
