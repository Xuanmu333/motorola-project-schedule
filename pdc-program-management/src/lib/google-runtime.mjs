// The production server needs these service clients, not the entire Google discovery catalogue.
import {auth, sheets} from 'googleapis/build/src/apis/sheets/index.js';
import {drive} from 'googleapis/build/src/apis/drive/index.js';
import {slides} from 'googleapis/build/src/apis/slides/index.js';
import {cloudtasks} from 'googleapis/build/src/apis/cloudtasks/index.js';
import {iamcredentials} from 'googleapis/build/src/apis/iamcredentials/index.js';

export const google = {auth, sheets, drive, slides, cloudtasks, iamcredentials};
